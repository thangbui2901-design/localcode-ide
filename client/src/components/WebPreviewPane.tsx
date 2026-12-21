import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshCw,
  ExternalLink,
  X,
  Monitor,
  Tablet,
  Smartphone,
  RotateCw,
  Radio,
  ImagePlus,
  Zap,
  Download,
  PictureInPicture2
} from 'lucide-react';
import { WorkspaceFile } from '../types/ide';
import { CustomSelect } from './CustomSelect';
import { useI18n } from '../utils/i18n';
import {
  isNativeIpadBridgeAvailable,
  shareBlobNative,
  startNativeLocalWebServer,
  stopNativeLocalWebServer,
  updateNativeLocalWebServerFiles
} from '../utils/nativeIpadBridge';
import {
  ensureTsJsxTranspilerLoaded,
  isTsJsxTranspilerReady,
  needsTsOrJsxTranspile,
  transpileTsOrJsxSync
} from '../utils/tsJsxTranspiler';

const REACT_BARE_IMPORTS: Record<string, string> = {
  react: 'https://esm.sh/react@18.3.1',
  'react/jsx-runtime': 'https://esm.sh/react@18.3.1/jsx-runtime',
  'react/jsx-dev-runtime': 'https://esm.sh/react@18.3.1/jsx-runtime',
  'react-dom': 'https://esm.sh/react-dom@18.3.1',
  'react-dom/client': 'https://esm.sh/react-dom@18.3.1/client'
};

const REACT_IMPORT_MAP_SCRIPT = `<script type="importmap">${JSON.stringify({
  imports: REACT_BARE_IMPORTS
})}</script>`;

export type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

interface WebPreviewPaneProps {
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  selectedHtmlPath: string | null;
  revision: number;
  onSelectHtmlPath: (path: string) => void;
  onImportAssets: (fileList: FileList) => void;
  onConsoleMessage: (type: 'stdout' | 'stderr', text: string) => void;
  onExportSuccess?: (fileName: string) => void;
  onClose: () => void;
  onPopOutPip?: () => void;
  isPip?: boolean;
}

/** Chuẩn hóa đường dẫn tương đối hỗ trợ cả ./ và ../ */
function resolveRelativePath(rawUrl: string, baseDir: string): string {
  const clean = rawUrl.split('?')[0].split('#')[0].trim();
  const isRootRelative = clean.startsWith('/');
  const combined = isRootRelative ? clean.slice(1) : baseDir ? `${baseDir}/${clean}` : clean;
  const segments = combined.split('/');
  const stack: string[] = [];

  for (const seg of segments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      stack.pop();
    } else {
      stack.push(seg);
    }
  }
  return stack.join('/');
}

function lookupWorkspaceFile(
  rawUrl: string,
  baseDir: string,
  fileMap: Map<string, WorkspaceFile>
): WorkspaceFile | undefined {
  const candidates = [
    resolveRelativePath(rawUrl, baseDir),
    resolveRelativePath(rawUrl, '')
  ];
  const exts = ['', '.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
  for (const base of candidates) {
    if (!base) continue;
    for (const ext of exts) {
      const hit = fileMap.get(`${base}${ext}`);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** Phân giải đệ quy @import và url(...) trong CSS (chống lặp vô hạn) */
function resolveCssContent(
  cssText: string,
  cssBaseDir: string,
  fileMap: Map<string, WorkspaceFile>,
  visited: Set<string> = new Set()
): string {
  const withImports = cssText.replace(
    /@import\s+(?:url\(\s*(['"]?)([^'")]+)\1\s*\)|(['"])([^'"]+)\3)\s*([^;]*);/gi,
    (full, _q1, urlFromFn, _q2, urlFromStr, mediaQuery) => {
      const rawImportUrl = (urlFromFn || urlFromStr || '').trim();
      if (!rawImportUrl || /^(https?:|data:|blob:)/i.test(rawImportUrl)) {
        return full;
      }
      const matched = lookupWorkspaceFile(rawImportUrl, cssBaseDir, fileMap);
      if (!matched || matched.language !== 'css') {
        return full;
      }
      if (visited.has(matched.path)) {
        return `/* Bỏ qua vòng lặp @import: ${matched.path} */`;
      }

      const nextVisited = new Set(visited);
      nextVisited.add(matched.path);
      const subSlash = matched.path.lastIndexOf('/');
      const subDir = subSlash >= 0 ? matched.path.slice(0, subSlash) : '';
      const inlined = resolveCssContent(matched.content, subDir, fileMap, nextVisited);
      const mq = (mediaQuery || '').trim();

      return mq ? `@media ${mq} {\n${inlined}\n}` : `/* @import "${matched.path}" */\n${inlined}`;
    }
  );

  return withImports.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, _quote, rawUrl) => {
    const trimmed = rawUrl.trim();
    if (!trimmed || /^(https?:|data:|blob:|#)/i.test(trimmed)) return full;
    const matched = lookupWorkspaceFile(trimmed, cssBaseDir, fileMap);
    if (!matched || !matched.content.startsWith('data:')) return full;
    return `url("${matched.content}")`;
  });
}

function escapeInlineScript(jsCode: string): string {
  return jsCode.replace(/<\/(script)/gi, '<\\/$1');
}

const NPM_SPECIFIER_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*(?:\/.*)?$/i;

function resolveNpmEsmUrl(spec: string, withReactDeps: boolean): string | null {
  if (!spec || spec.startsWith('.') || spec.startsWith('/')) return null;
  if (/^(https?:|data:|blob:)/i.test(spec)) return null;
  if (REACT_BARE_IMPORTS[spec]) return REACT_BARE_IMPORTS[spec];
  if (!NPM_SPECIFIER_RE.test(spec)) return null;
  const encoded = spec.replace(/\s+/g, '');
  if (withReactDeps) {
    const sep = encoded.includes('?') ? '&' : '?';
    return `https://esm.sh/${encoded}${sep}deps=react@18.3.1,react-dom@18.3.1`;
  }
  return `https://esm.sh/${encoded}`;
}

/** Build a tiny ES module that injects/updates a <style data-source="..."> tag (enables Vite-style `import './styles.css'` + CSS Hot-Reload!) */
function buildCssImportModuleDataUrl(
  cssFile: WorkspaceFile,
  fileMap: Map<string, WorkspaceFile>
): string {
  const slash = cssFile.path.lastIndexOf('/');
  const cssDir = slash >= 0 ? cssFile.path.slice(0, slash) : '';
  const resolvedCss = resolveCssContent(cssFile.content, cssDir, fileMap, new Set([cssFile.path]));
  const modCode = [
    `const __path = ${JSON.stringify(cssFile.path)};`,
    `const __css = ${JSON.stringify(resolvedCss)};`,
    `let __style = null;`,
    `const __nodes = document.querySelectorAll('style[data-source]');`,
    `for (let i = 0; i < __nodes.length; i++) { if (__nodes[i].getAttribute('data-source') === __path) { __style = __nodes[i]; break; } }`,
    `if (!__style) { __style = document.createElement('style'); __style.setAttribute('data-source', __path); document.head.appendChild(__style); }`,
    `__style.textContent = __css;`,
    `export default __css;`
  ].join('\n');
  return `data:text/javascript;charset=utf-8,${encodeURIComponent(modCode)}`;
}

/** Tạo bộ phân giải ES Module (import / export) sang Data URL an toàn trong iframe sandbox tách biệt origin */
function createJsModuleBundler(fileMap: Map<string, WorkspaceFile>, withReactDeps: boolean) {
  const urlCache = new Map<string, string>();
  const visiting = new Set<string>();
  const createdUrls: string[] = [];

  const transformJsCode = (code: string, baseDir: string): string => {
    const resolveSpecifier = (spec: string): string | null => {
      if (!spec || /^(https?:|data:|blob:)/i.test(spec)) return null;
      if (REACT_BARE_IMPORTS[spec]) return REACT_BARE_IMPORTS[spec];

      const isLocalPath = spec.startsWith('.') || spec.startsWith('/');
      const matched = lookupWorkspaceFile(spec, baseDir, fileMap);
      if (matched) {
        if (matched.language === 'javascript' || matched.language === 'typescript') {
          return getJsBlobUrl(matched);
        }
        if (matched.language === 'css') {
          return buildCssImportModuleDataUrl(matched, fileMap);
        }
        if (matched.language === 'json') {
          const jsonModuleCode = `export default ${matched.content};\n`;
          return `data:text/javascript;charset=utf-8,${encodeURIComponent(jsonModuleCode)}`;
        }
        if (matched.language === 'asset' && matched.content.startsWith('data:')) {
          const assetMod = `export default ${JSON.stringify(matched.content)};\n`;
          return `data:text/javascript;charset=utf-8,${encodeURIComponent(assetMod)}`;
        }
      }

      if (!isLocalPath) {
        return resolveNpmEsmUrl(spec, withReactDeps);
      }
      return null;
    };

    let out = code.replace(
      /(\b(?:import|export)\b[^;'"]*?\bfrom\s*)(['"])([^'"]+)\2/g,
      (full, prefix, quote, spec) => {
        const mappedUrl = resolveSpecifier(spec);
        return mappedUrl ? `${prefix}${quote}${mappedUrl}${quote}` : full;
      }
    );

    out = out.replace(/(\bimport\s*)(['"])([^'"]+)\2/g, (full, prefix, quote, spec) => {
      const mappedUrl = resolveSpecifier(spec);
      return mappedUrl ? `${prefix}${quote}${mappedUrl}${quote}` : full;
    });

    out = out.replace(/(\bimport\s*\(\s*)(['"])([^'"]+)\2(\s*\))/g, (full, prefix, quote, spec, suffix) => {
      const mappedUrl = resolveSpecifier(spec);
      return mappedUrl ? `${prefix}${quote}${mappedUrl}${quote}${suffix}` : full;
    });

    return out;
  };

  const getJsBlobUrl = (jsFile: WorkspaceFile): string => {
    const cached = urlCache.get(jsFile.path);
    if (cached) return cached;
    if (visiting.has(jsFile.path)) return '';

    visiting.add(jsFile.path);
    const slash = jsFile.path.lastIndexOf('/');
    const jsDir = slash >= 0 ? jsFile.path.slice(0, slash) : '';
    const compiled = needsTsOrJsxTranspile(jsFile.name)
      ? transpileTsOrJsxSync(jsFile.content, jsFile.name).code
      : jsFile.content;
    const transformed = transformJsCode(compiled, jsDir);

    const url = `data:text/javascript;charset=utf-8,${encodeURIComponent(transformed)}`;
    urlCache.set(jsFile.path, url);
    visiting.delete(jsFile.path);
    return url;
  };

  return { getJsBlobUrl, transformJsCode, createdUrls };
}

/** Đóng gói mã JS/TS/TSX thành Data URL (dùng khi xuất 1 tệp HTML độc lập để không phụ thuộc Blob URL tạm thời) */
function createStandaloneJsDataUrl(
  jsFile: WorkspaceFile,
  fileMap: Map<string, WorkspaceFile>,
  withReactDeps: boolean,
  visiting: Set<string> = new Set()
): string {
  if (visiting.has(jsFile.path)) return '';
  visiting.add(jsFile.path);

  const slash = jsFile.path.lastIndexOf('/');
  const baseDir = slash >= 0 ? jsFile.path.slice(0, slash) : '';

  const resolveExportSpecifier = (spec: string): string | null => {
    if (!spec || /^(https?:|data:|blob:)/i.test(spec)) return null;
    if (REACT_BARE_IMPORTS[spec]) return REACT_BARE_IMPORTS[spec];

    const isLocalPath = spec.startsWith('.') || spec.startsWith('/');
    const matched = lookupWorkspaceFile(spec, baseDir, fileMap);
    if (matched) {
      if (matched.language === 'javascript' || matched.language === 'typescript') {
        return createStandaloneJsDataUrl(matched, fileMap, withReactDeps, new Set(visiting));
      }
      if (matched.language === 'css') {
        return buildCssImportModuleDataUrl(matched, fileMap);
      }
      if (matched.language === 'json') {
        const jsonCode = `export default ${matched.content};\n`;
        return `data:application/javascript;charset=utf-8,${encodeURIComponent(jsonCode)}`;
      }
      if (matched.language === 'asset' && matched.content.startsWith('data:')) {
        const assetCode = `export default ${JSON.stringify(matched.content)};\n`;
        return `data:application/javascript;charset=utf-8,${encodeURIComponent(assetCode)}`;
      }
    }

    if (!isLocalPath) {
      return resolveNpmEsmUrl(spec, withReactDeps);
    }
    return null;
  };

  const compiled = needsTsOrJsxTranspile(jsFile.name)
    ? transpileTsOrJsxSync(jsFile.content, jsFile.name).code
    : jsFile.content;

  let out = compiled.replace(
    /(\b(?:import|export)\b[^;'"]*?\bfrom\s*)(['"])([^'"]+)\2/g,
    (full, prefix, quote, spec) => {
      const mapped = resolveExportSpecifier(spec);
      return mapped ? `${prefix}${quote}${mapped}${quote}` : full;
    }
  );

  out = out.replace(/(\bimport\s*)(['"])([^'"]+)\2/g, (full, prefix, quote, spec) => {
    const mapped = resolveExportSpecifier(spec);
    return mapped ? `${prefix}${quote}${mapped}${quote}` : full;
  });

  return `data:application/javascript;charset=utf-8,${encodeURIComponent(out)}`;
}

function buildBundledHtml(
  targetHtml: WorkspaceFile | null,
  allFiles: WorkspaceFile[],
  standaloneExport = false
): { html: string; blobUrls: string[] } {
  const fileMap = new Map<string, WorkspaceFile>();
  allFiles.forEach((f) => fileMap.set(f.path, f));

  const usesReactOrTsx = allFiles.some(
    (f) =>
      /\.(?:tsx|jsx)$/i.test(f.name) ||
      ((f.language === 'javascript' || f.language === 'typescript') &&
        /from\s+['"]react(?:-dom)?(?:\/client)?['"]/.test(f.content))
  );

  const { getJsBlobUrl, transformJsCode, createdUrls } = createJsModuleBundler(
    fileMap,
    usesReactOrTsx
  );

  const virtualAssets: Record<string, { content: string; mime: string }> = {};
  allFiles.forEach((f) => {
    if (f.language === 'json') {
      virtualAssets[f.path] = { content: f.content, mime: 'application/json;charset=utf-8' };
    } else if (f.language === 'asset' && f.content.startsWith('data:')) {
      const mimeMatch = f.content.match(/^data:([^;]+);/);
      virtualAssets[f.path] = {
        content: f.content,
        mime: mimeMatch ? mimeMatch[1] : 'application/octet-stream'
      };
    }
  });

  const slashIdx = targetHtml ? targetHtml.path.lastIndexOf('/') : -1;
  const baseDir = slashIdx >= 0 && targetHtml ? targetHtml.path.slice(0, slashIdx) : '';

  const bridgeScript = standaloneExport
    ? ''
    : `
<script>
(function () {
  var VIRTUAL_ASSETS = ${escapeInlineScript(JSON.stringify(virtualAssets))};
  var CURRENT_BASE_DIR = ${JSON.stringify(baseDir)};

  function resolveAssetEntry(url) {
    if (typeof url !== 'string') return null;
    if (/^(https?:|data:|blob:)/i.test(url)) return null;
    var clean = url.split('?')[0].split('#')[0].trim().replace(/^\\.?\\//, '');
    return VIRTUAL_ASSETS[clean] || null;
  }

  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      var entry = resolveAssetEntry(url);
      if (entry) {
        if (entry.content.indexOf('data:') === 0) {
          return origFetch.call(window, entry.content, init);
        }
        return Promise.resolve(new Response(entry.content, {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': entry.mime }
        }));
      }
      return origFetch.apply(window, arguments);
    };
  }

  function send(level, args) {
    try {
      var formatted = Array.prototype.slice.call(args).map(function (item) {
        if (typeof item === 'object' && item !== null) {
          try { return JSON.stringify(item, null, 2); } catch (e) { return String(item); }
        }
        return String(item);
      }).join(' ');
      window.parent.postMessage({
        source: 'localcode-live-preview',
        level: level,
        text: formatted + '\\n'
      }, '*');
    } catch (err) {}
  }

  var origLog = console.log;
  var origWarn = console.warn;
  var origErr = console.error;
  console.log = function () { send('log', arguments); origLog.apply(console, arguments); };
  console.warn = function () { send('warn', arguments); origWarn.apply(console, arguments); };
  console.error = function () { send('error', arguments); origErr.apply(console, arguments); };

  document.addEventListener('click', function (e) {
    var el = e.target;
    while (el && el.tagName !== 'A') {
      el = el.parentElement;
    }
    if (!el) return;
    var href = el.getAttribute('href');
    if (!href) return;
    if (/^(https?:|mailto:|tel:|javascript:|data:|blob:)/i.test(href)) return;

    if (href.charAt(0) === '#') {
      var id = href.slice(1);
      var targetEl = id ? document.getElementById(id) : null;
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }

    e.preventDefault();
    window.parent.postMessage({
      source: 'localcode-live-preview',
      action: 'navigate',
      href: href,
      baseDir: CURRENT_BASE_DIR
    }, '*');
  }, true);

  function showPreviewErrorOverlay(title, detail) {
    try {
      var mount = function () {
        var existing = document.getElementById('__lc_error_overlay__');
        if (existing) existing.remove();
        var wrap = document.createElement('div');
        wrap.id = '__lc_error_overlay__';
        wrap.setAttribute('style', 'position:fixed;inset:0;z-index:2147483647;background:rgba(12,14,22,0.82);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;padding:20px;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;');
        var card = document.createElement('div');
        card.setAttribute('style', 'width:100%;max-width:560px;background:linear-gradient(160deg,rgba(32,20,28,0.96),rgba(17,19,28,0.98));color:#f8fafc;border-radius:20px;box-shadow:0 24px 60px -12px rgba(0,0,0,0.65),inset 0 1px 0 rgba(255,255,255,0.08);padding:20px 22px;overflow:hidden;');
        var hdr = document.createElement('div');
        hdr.setAttribute('style', 'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;');
        var badgeWrap = document.createElement('div');
        badgeWrap.setAttribute('style', 'display:flex;align-items:center;gap:8px;min-width:0;');
        var dot = document.createElement('span');
        dot.setAttribute('style', 'width:9px;height:9px;border-radius:999px;background:#fb7185;box-shadow:0 0 12px #fb7185;flex-shrink:0;');
        var ttl = document.createElement('div');
        ttl.textContent = title || 'Preview Error';
        ttl.setAttribute('style', 'font-size:13px;font-weight:700;color:#fda4af;letter-spacing:-0.01em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;');
        badgeWrap.appendChild(dot);
        badgeWrap.appendChild(ttl);
        var btn = document.createElement('button');
        btn.textContent = '✕';
        btn.setAttribute('style', 'width:26px;height:26px;border-radius:999px;border:none;background:rgba(255,255,255,0.08);color:#cbd5e1;cursor:pointer;font-size:12px;flex-shrink:0;');
        btn.onclick = function () { wrap.remove(); };
        hdr.appendChild(badgeWrap);
        hdr.appendChild(btn);
        var pre = document.createElement('pre');
        pre.textContent = String(detail || '');
        pre.setAttribute('style', 'margin:0;padding:12px 14px;border-radius:14px;background:rgba(0,0,0,0.4);color:#fecdd3;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;word-break:break-word;max-height:52vh;overflow:auto;');
        var hint = document.createElement('div');
        hint.textContent = 'Sửa lỗi trong Editor — Live Preview sẽ tự động cập nhật lại ngay.';
        hint.setAttribute('style', 'margin-top:10px;font-size:11px;color:#94a3b8;');
        card.appendChild(hdr);
        card.appendChild(pre);
        card.appendChild(hint);
        wrap.appendChild(card);
        (document.body || document.documentElement).appendChild(wrap);
      };
      if (document.body) mount();
      else document.addEventListener('DOMContentLoaded', mount, { once: true });
    } catch (err) {}
  }

  window.__lcReportPreviewError = function (fileName, message) {
    showPreviewErrorOverlay('Compile Error · ' + (fileName || 'TS/JSX'), message);
  };

  window.addEventListener('error', function (e) {
    var msg = (e.message || 'Unknown error') + (e.lineno ? ' (dòng ' + e.lineno + ')' : '');
    send('error', ['[Runtime Error] ' + msg]);
    showPreviewErrorOverlay('Runtime Error', e.error && e.error.stack ? e.error.stack : msg);
  });
  window.addEventListener('unhandledrejection', function (e) {
    var reasonText = e.reason && e.reason.stack ? e.reason.stack : (e.reason && e.reason.message ? e.reason.message : String(e.reason));
    send('error', ['[Promise Error] ' + (e.reason && e.reason.message ? e.reason.message : String(e.reason))]);
    showPreviewErrorOverlay('Unhandled Promise Rejection', reasonText);
  });

  // Safe postMessage bridge for CSS Hot Reload & Scroll Sync (works inside strict opaque sandbox)
  var scrollTimer = null;
  window.addEventListener('scroll', function () {
    if (scrollTimer) return;
    scrollTimer = window.setTimeout(function () {
      scrollTimer = null;
      try {
        window.parent.postMessage({
          source: 'localcode-live-preview',
          action: 'scroll',
          x: window.scrollX || 0,
          y: window.scrollY || 0
        }, '*');
      } catch (err) {}
    }, 140);
  }, { passive: true });

  window.addEventListener('message', function (e) {
    var msg = e.data;
    if (!msg || msg.source !== 'localcode-host') return;
    if (msg.action === 'restore-scroll') {
      try { window.scrollTo(Number(msg.x) || 0, Number(msg.y) || 0); } catch (err) {}
      return;
    }
    if (msg.action === 'css-hot' && Array.isArray(msg.updates)) {
      var updatedAny = false;
      var styles = document.querySelectorAll('style[data-source]');
      for (var i = 0; i < msg.updates.length; i++) {
        var u = msg.updates[i];
        for (var j = 0; j < styles.length; j++) {
          if (styles[j].getAttribute('data-source') === u.path && styles[j].textContent !== u.css) {
            styles[j].textContent = u.css;
            updatedAny = true;
          }
        }
      }
      if (updatedAny) {
        try {
          window.parent.postMessage({
            source: 'localcode-live-preview',
            action: 'css-hot-ack'
          }, '*');
        } catch (err) {}
      }
    }
  });
})();
</script>`;

  if (!targetHtml) {
    const cssBlocks = allFiles
      .filter((f) => f.language === 'css')
      .map((f) => {
        const slash = f.path.lastIndexOf('/');
        const cssDir = slash >= 0 ? f.path.slice(0, slash) : '';
        const resolvedCss = resolveCssContent(f.content, cssDir, fileMap, new Set([f.path]));
        return `<style data-source="${f.path}">\n${resolvedCss}\n</style>`;
      })
      .join('\n');

    const jsBlocks = allFiles
      .filter((f) => f.language === 'javascript' || f.language === 'typescript')
      .map((f) => {
        if (standaloneExport) {
          const dataUrl = createStandaloneJsDataUrl(f, fileMap, usesReactOrTsx);
          return `<script type="module" src="${dataUrl}"></script>`;
        }
        const blobUrl = getJsBlobUrl(f);
        return `<script type="module" data-source="${f.path}" src="${blobUrl}"></script>`;
      })
      .join('\n');

    return {
      html: `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Live Preview</title>
  ${usesReactOrTsx ? REACT_IMPORT_MAP_SCRIPT : ''}
  ${bridgeScript}
  ${cssBlocks}
</head>
<body style="font-family: system-ui, sans-serif; margin: 0; padding: ${usesReactOrTsx ? '0' : '20px'};">
  <div id="root">${
    usesReactOrTsx
      ? ''
      : '<p style="opacity: 0.7; font-size: 13px;">Đang chạy xem trước trực tiếp (tạo thêm tệp <b>index.html</b> để thiết kế giao diện đầy đủ).</p>'
  }</div>
  ${jsBlocks}
</body>
</html>`,
      blobUrls: createdUrls
    };
  }

  let html = targetHtml.content;

  // 1. Nhúng <link rel="stylesheet" href="..."> (kèm @import đệ quy) và favicon
  html = html.replace(/<link\b[^>]*>/gi, (tag) => {
    const hrefMatch = tag.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) return tag;
    const href = hrefMatch[1];
    if (/^(https?:|data:|blob:)/i.test(href)) return tag;

    if (/rel\s*=\s*["']?stylesheet["']?/i.test(tag)) {
      const matched = lookupWorkspaceFile(href, baseDir, fileMap);
      if (!matched) return tag;
      const cssSlash = matched.path.lastIndexOf('/');
      const cssDir = cssSlash >= 0 ? matched.path.slice(0, cssSlash) : '';
      const resolvedCss = resolveCssContent(matched.content, cssDir, fileMap, new Set([matched.path]));
      return standaloneExport
        ? `<style>\n${resolvedCss}\n</style>`
        : `<style data-source="${matched.path}">\n${resolvedCss}\n</style>`;
    }

    if (/rel\s*=\s*["']?[^"']*icon[^"']*["']?/i.test(tag)) {
      const matched = lookupWorkspaceFile(href, baseDir, fileMap);
      if (matched && matched.content.startsWith('data:')) {
        return tag.replace(hrefMatch[0], `href="${matched.content}"`);
      }
    }
    return tag;
  });

  // 2. Xử lý <script src="..."> và <script> nội tuyến
  html = html.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (full, attrs: string, innerCode: string) => {
      const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
      const isModuleAttr = /\btype\s*=\s*["']?module["']?/i.test(attrs);

      if (srcMatch) {
        const src = srcMatch[1];
        if (/^(https?:|data:|blob:)/i.test(src)) return full;

        const matched = lookupWorkspaceFile(src, baseDir, fileMap);
        if (!matched) return full;

        const needsTranspile = needsTsOrJsxTranspile(matched.name);
        const hasModuleSyntax = needsTranspile || /\b(?:import|export)\b/.test(matched.content);

        // Khi xuất 1 tệp HTML độc lập: nhúng trực tiếp code JS vào thẻ <script> (hoặc data: URL nếu có import / TS / JSX)
        if (standaloneExport) {
          const cleanAttrs = attrs.replace(srcMatch[0], '').trim();
          const typeAttr = !isModuleAttr && hasModuleSyntax ? ' type="module"' : '';
          const attrString = `${typeAttr}${cleanAttrs ? ` ${cleanAttrs}` : ''}`;

          if (hasModuleSyntax) {
            const dataUrl = createStandaloneJsDataUrl(matched, fileMap, usesReactOrTsx);
            return `<script${attrString} src="${dataUrl}"></script>`;
          }
          return `<script${attrString}>\n${escapeInlineScript(matched.content)}\n</script>`;
        }

        const blobUrl = getJsBlobUrl(matched);
        let nextAttrs = attrs.replace(srcMatch[0], `src="${blobUrl}"`);
        if (!isModuleAttr && hasModuleSyntax) {
          nextAttrs = ` type="module"${nextAttrs}`;
        }
        return `<script${nextAttrs}></script>`;
      }

      const transformedInline =
        isModuleAttr && !standaloneExport ? transformJsCode(innerCode, baseDir) : innerCode;
      return `<script${attrs}>${escapeInlineScript(transformedInline)}</script>`;
    }
  );

  // 3. Ánh xạ thuộc tính src="./..." trên <img>, <source>, <video>, <audio>
  html = html.replace(
    /<(img|source|video|audio)\b([^>]*?)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>/gi,
    (full, tagName, before, srcVal, after) => {
      if (/^(https?:|data:|blob:)/i.test(srcVal)) return full;
      const matched = lookupWorkspaceFile(srcVal, baseDir, fileMap);
      if (!matched || !matched.content.startsWith('data:')) return full;
      return `<${tagName}${before}src="${matched.content}"${after}>`;
    }
  );

  // 4. Ánh xạ @import và url('./...') trong thẻ <style> nội tuyến
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_full, attrs, cssBody) => {
    const resolvedInlineCss = resolveCssContent(cssBody, baseDir, fileMap);
    return `<style${attrs}>${resolvedInlineCss}</style>`;
  });

  const hasImportMap = /type\s*=\s*["']?importmap["']?/i.test(html);
  const headInject = [
    usesReactOrTsx && !hasImportMap ? REACT_IMPORT_MAP_SCRIPT : '',
    bridgeScript
  ]
    .filter(Boolean)
    .join('\n');

  if (headInject) {
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${headInject}`);
    } else {
      html = `${headInject}\n${html}`;
    }
  }

  return { html, blobUrls: createdUrls };
}

export const WebPreviewPane: React.FC<WebPreviewPaneProps> = ({
  files,
  activeFile,
  selectedHtmlPath,
  revision,
  onSelectHtmlPath,
  onImportAssets,
  onConsoleMessage,
  onExportSuccess,
  onClose,
  onPopOutPip,
  isPip = false
}) => {
  const { pick } = useI18n();
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [isLandscape, setIsLandscape] = useState(false);
  const [manualReloadKey, setManualReloadKey] = useState(0);
  const [debouncedHtml, setDebouncedHtml] = useState<string>('');
  const [cssHotFlashed, setCssHotFlashed] = useState(false);
  const [navigatedPath, setNavigatedPath] = useState<string | null>(null);
  const [nativeServerInfo, setNativeServerInfo] = useState<{ port: number; url: string } | null>(null);
  const [transpilerReady, setTranspilerReady] = useState<boolean>(() => isTsJsxTranspilerReady());

  const hasTsOrJsxFiles = useMemo(
    () => files.some((f) => needsTsOrJsxTranspile(f.name)),
    [files]
  );

  useEffect(() => {
    if (!hasTsOrJsxFiles || transpilerReady) return;
    let cancelled = false;
    void ensureTsJsxTranspilerLoaded().then((ok) => {
      if (!cancelled && ok) setTranspilerReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [hasTsOrJsxFiles, transpilerReady]);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const savedScrollRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastStructuralSigRef = useRef<string>('');
  const hotFlashTimerRef = useRef<number | null>(null);
  const activeBlobUrlsRef = useRef<string[]>([]);

  const filesRef = useRef(files);
  filesRef.current = files;

  const htmlFiles = useMemo(() => files.filter((f) => f.language === 'html'), [files]);

  useEffect(() => {
    if (activeFile?.language === 'html') {
      setNavigatedPath(activeFile.path);
    }
  }, [activeFile?.path, activeFile?.language]);

  useEffect(() => {
    if (selectedHtmlPath) {
      setNavigatedPath(selectedHtmlPath);
    }
  }, [selectedHtmlPath]);

  const targetHtmlFile = useMemo(() => {
    if (navigatedPath) {
      const found = htmlFiles.find((f) => f.path === navigatedPath);
      if (found) return found;
    }
    if (activeFile?.language === 'html') return activeFile;
    if (selectedHtmlPath) {
      const found = htmlFiles.find((f) => f.path === selectedHtmlPath);
      if (found) return found;
    }
    return htmlFiles.find((f) => f.name.toLowerCase() === 'index.html') || htmlFiles[0] || null;
  }, [navigatedPath, activeFile, selectedHtmlPath, htmlFiles]);

  const structuralSignature = useMemo(() => {
    const nonCssParts = files
      .filter((f) => f.language !== 'css')
      .map((f) => `${f.path}:${f.content.length}:${f.language === 'asset' ? '' : f.content}`)
      .join('|');
    return `${targetHtmlFile?.path || 'virtual'}::${manualReloadKey}::${nonCssParts}`;
  }, [files, targetHtmlFile, manualReloadKey]);

  const cssSignature = useMemo(() => {
    return files
      .filter((f) => f.language === 'css')
      .map((f) => `${f.path}:${f.content}`)
      .join('|');
  }, [files]);

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.source !== iframeRef.current?.contentWindow) return;
      if (e.data?.source !== 'localcode-live-preview') return;

      if (e.data.action === 'scroll') {
        savedScrollRef.current = {
          x: Number(e.data.x) || 0,
          y: Number(e.data.y) || 0
        };
        return;
      }

      if (e.data.action === 'css-hot-ack') {
        setCssHotFlashed(true);
        if (hotFlashTimerRef.current) window.clearTimeout(hotFlashTimerRef.current);
        hotFlashTimerRef.current = window.setTimeout(() => setCssHotFlashed(false), 1100);
        return;
      }

      if (e.data.action === 'navigate') {
        const rawHref = String(e.data.href || '');
        const fromDir = String(e.data.baseDir || '');
        const resolved = resolveRelativePath(rawHref, fromDir);
        const currentHtmls = filesRef.current.filter((f) => f.language === 'html');

        const matchedPage =
          currentHtmls.find((f) => f.path === resolved) ||
          currentHtmls.find((f) => f.path === `${resolved}.html`) ||
          currentHtmls.find((f) => f.path === `${resolved}/index.html`);

        if (matchedPage) {
          savedScrollRef.current = { x: 0, y: 0 };
          setNavigatedPath(matchedPage.path);
          onSelectHtmlPath(matchedPage.path);
        } else {
          onConsoleMessage(
            'stderr',
            `[Live Server] Không tìm thấy trang "${rawHref}" trong Workspace.\n`
          );
        }
        return;
      }

      const level = e.data.level;
      const text = String(e.data.text ?? '');
      if (level === 'error' || level === 'warn') {
        onConsoleMessage('stderr', level === 'warn' ? `[Warn] ${text}` : text);
      } else {
        onConsoleMessage('stdout', text);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onConsoleMessage, onSelectHtmlPath]);

  useEffect(() => {
    return () => {
      if (hotFlashTimerRef.current) window.clearTimeout(hotFlashTimerRef.current);
      activeBlobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      if (isNativeIpadBridgeAvailable()) {
        void stopNativeLocalWebServer();
      }
    };
  }, []);

  // Start & live-sync real Swift NWListener HTTP Server (http://127.0.0.1:<port>) on native iPadOS/iOS
  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    let cancelled = false;
    const payload = files.map((f) => ({ path: f.path, content: f.content }));
    const entry = targetHtmlFile?.path || 'index.html';

    if (nativeServerInfo?.port) {
      void updateNativeLocalWebServerFiles(payload);
    } else {
      void startNativeLocalWebServer(payload, entry).then((info) => {
        if (!cancelled && info) {
          setNativeServerInfo(info);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [files, targetHtmlFile?.path, nativeServerInfo?.port]);

  useEffect(() => {
    if (hasTsOrJsxFiles && !transpilerReady) return;
    const timer = window.setTimeout(() => {
      const prevUrls = activeBlobUrlsRef.current;
      const { html, blobUrls } = buildBundledHtml(targetHtmlFile, filesRef.current, false);
      activeBlobUrlsRef.current = blobUrls;
      lastStructuralSigRef.current = structuralSignature;
      setDebouncedHtml(html);

      if (prevUrls.length > 0) {
        window.setTimeout(() => {
          prevUrls.forEach((u) => URL.revokeObjectURL(u));
        }, 1500);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [structuralSignature, targetHtmlFile, hasTsOrJsxFiles, transpilerReady]);

  useEffect(() => {
    if (!debouncedHtml) return;
    if (lastStructuralSigRef.current !== structuralSignature) return;

    const timer = window.setTimeout(() => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;

      const currentFiles = filesRef.current;
      const fileMap = new Map<string, WorkspaceFile>();
      currentFiles.forEach((f) => fileMap.set(f.path, f));

      const updates = currentFiles
        .filter((f) => f.language === 'css')
        .map((cssFile) => {
          const slash = cssFile.path.lastIndexOf('/');
          const cssDir = slash >= 0 ? cssFile.path.slice(0, slash) : '';
          const resolvedCss = resolveCssContent(
            cssFile.content,
            cssDir,
            fileMap,
            new Set([cssFile.path])
          );
          return { path: cssFile.path, css: resolvedCss };
        });

      if (updates.length > 0) {
        win.postMessage({ source: 'localcode-host', action: 'css-hot', updates }, '*');
      }
    }, 120);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cssSignature, revision]);

  const handleIframeLoad = useCallback(() => {
    try {
      const win = iframeRef.current?.contentWindow;
      const { x, y } = savedScrollRef.current;
      if (win && (x > 0 || y > 0)) {
        win.postMessage({ source: 'localcode-host', action: 'restore-scroll', x, y }, '*');
      }
    } catch {
      // Bỏ qua
    }
  }, []);

  const handleOpenInNewTab = () => {
    if (nativeServerInfo?.port) {
      const entry = targetHtmlFile?.path || 'index.html';
      const liveUrl = `http://127.0.0.1:${nativeServerInfo.port}/${entry}`;
      window.open(liveUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const { html, blobUrls } = buildBundledHtml(targetHtmlFile, files, false);
    const pageBlob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(pageBlob);
    window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
      blobUrls.forEach((u) => URL.revokeObjectURL(u));
    }, 60000);
  };

  /** Xuất 1 tệp HTML độc lập (đã nhúng sẵn toàn bộ CSS, JS và hình ảnh) */
  const handleExportStandaloneHtml = () => {
    const { html } = buildBundledHtml(targetHtmlFile, files, true);
    const fileName = targetHtmlFile?.name || 'index.html';
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    void shareBlobNative(fileName, blob).then((sharedNatively) => {
      if (!sharedNatively) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
      }
      onExportSuccess?.(fileName);
    });
  };

  const deviceDimensions =
    viewport === 'mobile'
      ? isLandscape
        ? { width: 844, height: 390, label: 'Mobile' }
        : { width: 390, height: 844, label: 'Mobile' }
      : viewport === 'tablet'
        ? isLandscape
          ? { width: 1024, height: 768, label: 'Tablet' }
          : { width: 768, height: 1024, label: 'Tablet' }
        : null;

  return (
    <div
      style={{ backgroundColor: isPip ? 'transparent' : 'var(--bg-panel-alt)' }}
      className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
    >
      <div
        style={{ backgroundColor: isPip ? 'transparent' : 'var(--bg-panel)' }}
        className="h-10 px-2.5 flex items-center justify-between gap-2 shrink-0"
      >
        <div
          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
          className="flex-1 min-w-0 h-7 px-3 rounded-full flex items-center gap-1.5 text-[11px]"
        >
          <span className="flex items-center gap-1 text-emerald-500 font-bold shrink-0">
            <Radio size={11.5} className="animate-pulse" />
            <span>LIVE</span>
          </span>
          <span style={{ color: 'var(--text-secondary)' }} className="hidden lg:inline truncate font-mono opacity-65">
            127.0.0.1:5500/
          </span>

          {htmlFiles.length > 1 ? (
            <CustomSelect
              value={targetHtmlFile?.path || ''}
              onChange={(val) => {
                setNavigatedPath(val);
                onSelectHtmlPath(val);
              }}
              size="xs"
              variant="ghost"
              align="left"
              className="font-mono font-semibold"
              options={htmlFiles.map((f) => ({ value: f.path, label: f.path }))}
            />
          ) : (
            <span style={{ color: 'var(--text-primary)' }} className="font-mono font-semibold truncate">
              {targetHtmlFile?.path || 'preview.html'}
            </span>
          )}

          {nativeServerInfo?.port && !cssHotFlashed && (
            <button
              type="button"
              onClick={handleOpenInNewTab}
              className="ml-auto px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-mono font-semibold hidden sm:inline-flex items-center gap-1 hover:brightness-110 transition-all shrink-0"
              title={pick('Mở bằng Safari (Live Server thật trên 127.0.0.1)', 'Open in Safari (Real 127.0.0.1 Live Server)')}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>:{nativeServerInfo.port}</span>
            </button>
          )}

          {cssHotFlashed && (
            <span className="ml-auto px-2 py-0.5 rounded-full bg-emerald-500/18 text-emerald-400 text-[10px] font-semibold flex items-center gap-0.5 shrink-0">
              <Zap size={10} />
              <span>CSS Hot</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => assetInputRef.current?.click()}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="h-7 px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1 hover:bg-[var(--bg-elevated)] active:scale-95 transition-all shrink-0"
          title="Tải ảnh (.png, .jpg, .svg), font hoặc .json vào Workspace"
        >
          <ImagePlus size={12} className="text-emerald-500" />
          <span className="hidden xl:inline">Asset</span>
        </button>
        <input
          ref={assetInputRef}
          type="file"
          multiple
          accept="image/*,.json,.woff,.woff2,.ttf,.otf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onImportAssets(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <div className="ios-segment-track flex items-center p-0.5 rounded-full gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setViewport('desktop');
              setIsLandscape(false);
            }}
            style={viewport === 'desktop' ? undefined : { color: 'var(--text-secondary)' }}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
              viewport === 'desktop' ? 'ios-segment-active' : 'hover:text-[var(--text-primary)]'
            }`}
            title={pick('Máy tính (100%)', 'Desktop (100%)')}
          >
            <Monitor size={12} />
          </button>
          <button
            type="button"
            onClick={() => setViewport('tablet')}
            style={viewport === 'tablet' ? undefined : { color: 'var(--text-secondary)' }}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
              viewport === 'tablet' ? 'ios-segment-active' : 'hover:text-[var(--text-primary)]'
            }`}
            title={pick('Máy tính bảng (768×1024)', 'Tablet (768×1024)')}
          >
            <Tablet size={12} />
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            style={viewport === 'mobile' ? undefined : { color: 'var(--text-secondary)' }}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
              viewport === 'mobile' ? 'ios-segment-active' : 'hover:text-[var(--text-primary)]'
            }`}
            title={pick('Điện thoại (390×844)', 'Mobile (390×844)')}
          >
            <Smartphone size={12} />
          </button>
          {viewport !== 'desktop' && (
            <button
              type="button"
              onClick={() => setIsLandscape((v) => !v)}
              style={{
                color: isLandscape ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="w-6 h-6 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] transition-all"
              title={pick('Xoay ngang / dọc', 'Rotate Portrait / Landscape')}
            >
              <RotateCw size={11.5} className={isLandscape ? 'rotate-90 transition-transform' : 'transition-transform'} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setManualReloadKey((k) => k + 1)}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
            title="Reload"
          >
            <RefreshCw size={12} />
          </button>

          <button
            type="button"
            onClick={handleExportStandaloneHtml}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-emerald-500 active:scale-95 transition-all"
            title="Export Standalone HTML"
          >
            <Download size={12} />
          </button>

          <button
            type="button"
            onClick={handleOpenInNewTab}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
            title="Open in New Tab"
          >
            <ExternalLink size={12} />
          </button>

          {!isPip && onPopOutPip && (
            <button
              type="button"
              onClick={onPopOutPip}
              style={{ color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
              title={pick('Tách thành cửa sổ nổi (PiP)', 'Pop out as floating window (PiP)')}
            >
              <PictureInPicture2 size={12} />
            </button>
          )}

          {!isPip && (
            <button
              type="button"
              onClick={onClose}
              style={{ color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-rose-500/15 hover:text-rose-400 active:scale-95 transition-all"
              title="Close Live Preview"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 w-full flex flex-col items-center overflow-auto bg-[#141418]/30 p-0">
        {deviceDimensions && (
          <div className="pt-2 pb-1 flex items-center gap-2 text-[10.5px] font-mono shrink-0" style={{ color: 'var(--text-secondary)' }}>
            <span
              style={{ backgroundColor: 'var(--bg-panel)' }}
              className="px-2.5 py-0.5 rounded-full font-semibold"
            >
              {deviceDimensions.label} · {deviceDimensions.width} × {deviceDimensions.height}px
            </span>
          </div>
        )}
        <div
          className={
            deviceDimensions
              ? 'flex-1 w-full flex items-start justify-center overflow-auto px-3 pb-4'
              : 'flex-1 w-full h-full flex'
          }
        >
          <iframe
            ref={iframeRef}
            key={`${targetHtmlFile?.path || 'virtual'}-${manualReloadKey}`}
            title="Live Server Preview"
            srcDoc={debouncedHtml}
            onLoad={handleIframeLoad}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            style={
              deviceDimensions
                ? {
                    width: `${deviceDimensions.width}px`,
                    height: `${deviceDimensions.height}px`,
                    maxWidth: 'none',
                    flexShrink: 0
                  }
                : undefined
            }
            className={
              deviceDimensions
                ? 'bg-white border-0 rounded-[24px] shadow-2xl transition-all duration-200'
                : 'bg-white border-0 w-full h-full flex-1'
            }
          />
        </div>
      </div>
    </div>
  );
};