import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Eye,
  Edit3,
  ImagePlus,
  FlaskConical,
  Trash2,
  X,
  Sparkles,
  ScanText
} from 'lucide-react';
import { useI18n } from '../../utils/i18n';
import {
  isNativeIpadBridgeAvailable,
  scanNativeDocumentText
} from '../../utils/nativeIpadBridge';
import { hapticSuccess } from '../../utils/iosNative';

interface ProblemNoteData {
  markdown: string;
  images: string[];
  quickInput: string;
  quickExpected: string;
}

interface ProblemNotesPaneProps {
  projectKey: string;
  onSendSampleToTests: (input: string, expectedOutput: string, name?: string) => void;
  onClose: () => void;
  autoScanTrigger?: number;
}

function storageKeyFor(projectKey: string): string {
  return `localcode.ipad.notes.v1::${projectKey || 'default'}`;
}

const DEFAULT_NOTE: ProblemNoteData = {
  markdown:
    '# Ghi chú & Đề bài\n\nDán đề bài LeetCode / Codeforces, ảnh chụp bảng, hoặc ghi chú độ phức tạp `O(N log N)` ở đây.\n\n**Input:**\n```\n5\n1 2 3 4 5\n```\n**Output:**\n```\n15\n```',
  images: [],
  quickInput: '',
  quickExpected: ''
};

function extractSamplesFromMarkdown(md: string): Array<{ input: string; expected: string }> {
  const results: Array<{ input: string; expected: string }> = [];
  // Match Input: ```...``` Output: ```...``` pairs
  const regex =
    /(?:input|đầu vào)[^\n]*\n+```[^\n]*\n([\s\S]*?)```[\s\S]*?(?:output|expected|đầu ra)[^\n]*\n+```[^\n]*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(md)) !== null) {
    results.push({
      input: m[1].trimEnd(),
      expected: m[2].trimEnd()
    });
  }
  return results;
}

export const ProblemNotesPane: React.FC<ProblemNotesPaneProps> = ({
  projectKey,
  onSendSampleToTests,
  onClose,
  autoScanTrigger = 0
}) => {
  const { pick } = useI18n();
  const [data, setData] = useState<ProblemNoteData>(DEFAULT_NOTE);
  const [previewMode, setPreviewMode] = useState(false);
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledAutoScanRef = useRef<number>(0);
  const nativeOcrAvailable = isNativeIpadBridgeAvailable();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKeyFor(projectKey));
      if (raw) {
        const parsed = JSON.parse(raw);
        setData({
          markdown: typeof parsed.markdown === 'string' ? parsed.markdown : DEFAULT_NOTE.markdown,
          images: Array.isArray(parsed.images) ? parsed.images : [],
          quickInput: typeof parsed.quickInput === 'string' ? parsed.quickInput : '',
          quickExpected: typeof parsed.quickExpected === 'string' ? parsed.quickExpected : ''
        });
        return;
      }
    } catch {
      // ignore
    }
    setData(DEFAULT_NOTE);
  }, [projectKey]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKeyFor(projectKey), JSON.stringify(data));
      } catch {
        // quota exceeded
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [data, projectKey]);

  const detectedSamples = useMemo(() => extractSamplesFromMarkdown(data.markdown), [data.markdown]);

  const handleNativeOcrScan = useCallback(async () => {
    if (isScanningOcr) return;
    setIsScanningOcr(true);
    try {
      const result = await scanNativeDocumentText();
      if (!result || !result.scanned) return;

      const ocrText = (result.text || '').trim();
      const previewDataUrl = result.imageBase64
        ? `data:${result.mimeType || 'image/jpeg'};base64,${result.imageBase64}`
        : '';

      if (!ocrText && !previewDataUrl) return;
      hapticSuccess();

      setData((prev) => {
        const isDefaultPlaceholder = prev.markdown.trim() === DEFAULT_NOTE.markdown.trim();
        let nextMarkdown = prev.markdown;
        if (ocrText) {
          const header = pick('## Đề bài quét từ giấy (VisionKit OCR)', '## Scanned Problem (VisionKit OCR)');
          nextMarkdown = isDefaultPlaceholder
            ? `${header}\n\n${ocrText}`
            : `${prev.markdown.trimEnd()}\n\n${header}\n\n${ocrText}`;
        }
        const nextImages = previewDataUrl
          ? [...prev.images.slice(-3), previewDataUrl]
          : prev.images;
        return {
          ...prev,
          markdown: nextMarkdown,
          images: nextImages
        };
      });
      setPreviewMode(false);
    } finally {
      setIsScanningOcr(false);
    }
  }, [isScanningOcr, pick]);

  useEffect(() => {
    if (!nativeOcrAvailable || !autoScanTrigger || autoScanTrigger === lastHandledAutoScanRef.current) {
      return;
    }
    lastHandledAutoScanRef.current = autoScanTrigger;
    void handleNativeOcrScan();
  }, [autoScanTrigger, nativeOcrAvailable, handleNativeOcrScan]);

  const appendImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      // Compress large screenshots for localStorage safety
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const compressed = c.toDataURL('image/jpeg', 0.82);
        setData((prev) => ({ ...prev, images: [...prev.images.slice(-3), compressed] }));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          appendImageFile(file);
        }
      }
    }
  };

  // Minimal safe markdown renderer for clean preview
  const renderMarkdownBlocks = (text: string) => {
    const lines = text.split('\n');
    const nodes: React.ReactNode[] = [];
    let inCode = false;
    let codeBuf: string[] = [];

    lines.forEach((line, i) => {
      if (line.trim().startsWith('```')) {
        if (!inCode) {
          inCode = true;
          codeBuf = [];
        } else {
          inCode = false;
          nodes.push(
            <pre
              key={`code-${i}`}
              style={{ backgroundColor: 'var(--bg-canvas)' }}
              className="my-2 p-2.5 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed"
            >
              {codeBuf.join('\n')}
            </pre>
          );
        }
        return;
      }

      if (inCode) {
        codeBuf.push(line);
        return;
      }

      if (line.startsWith('### ')) {
        nodes.push(
          <h3 key={i} className="text-xs font-bold mt-3 mb-1">
            {line.slice(4)}
          </h3>
        );
      } else if (line.startsWith('## ')) {
        nodes.push(
          <h2 key={i} className="text-sm font-bold mt-3 mb-1">
            {line.slice(3)}
          </h2>
        );
      } else if (line.startsWith('# ')) {
        nodes.push(
          <h1 key={i} className="text-base font-extrabold mt-1 mb-1.5">
            {line.slice(2)}
          </h1>
        );
      } else if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
        nodes.push(
          <div key={i} className="flex gap-2 text-xs leading-relaxed my-0.5 pl-1">
            <span style={{ color: 'var(--accent-primary)' }}>•</span>
            <span>{line.trim().slice(2)}</span>
          </div>
        );
      } else if (!line.trim()) {
        nodes.push(<div key={i} className="h-2" />);
      } else {
        nodes.push(
          <p key={i} className="text-xs leading-relaxed my-0.5" style={{ color: 'var(--text-primary)' }}>
            {line}
          </p>
        );
      }
    });

    return nodes;
  };

  return (
    <div
      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
      className="h-full flex flex-col overflow-hidden"
      onPaste={handlePaste}
    >
      {/* Borderless Header matching AI & Console */}
      <div
        style={{ backgroundColor: 'var(--bg-panel)' }}
        className="h-11 px-3 flex items-center justify-between gap-2 shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileText size={14} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
          <span className="text-[12.5px] font-bold tracking-tight truncate">
            {pick('Đề bài & Ghi chú', 'Problem & Notes')}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {nativeOcrAvailable && (
            <button
              type="button"
              disabled={isScanningOcr}
              onClick={() => void handleNativeOcrScan()}
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
                color: 'var(--accent-primary)'
              }}
              className="h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 hover:brightness-110 transition-all disabled:opacity-50"
              title={pick('Chụp & quét chữ đề bài từ giấy/bảng bằng Apple VisionKit (Offline OCR)', 'Scan problem statement from paper/board via Apple VisionKit OCR')}
            >
              <ScanText size={11.5} />
              <span>{isScanningOcr ? pick('Đang quét...', 'Scanning...') : 'OCR'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
            className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold flex items-center gap-1 hover:bg-[var(--bg-elevated)] transition-colors"
          >
            {previewMode ? <Edit3 size={11} /> : <Eye size={11} />}
            <span>{previewMode ? pick('Sửa', 'Edit') : pick('Xem đẹp', 'Preview')}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
            title={pick('Chèn ảnh đề bài (hoặc dán Ctrl+V / Cmd+V)', 'Attach problem image (or paste Ctrl+V / Cmd+V)')}
          >
            <ImagePlus size={13.5} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) appendImageFile(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={onClose}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-3 space-y-3">
        {/* Attached Problem Screenshots */}
        {data.images.length > 0 && (
          <div className="space-y-2">
            {data.images.map((src, idx) => (
              <div key={idx} className="relative group rounded-xl overflow-hidden bg-black/20">
                <img src={src} alt={`Attachment ${idx + 1}`} className="w-full h-auto max-h-56 object-contain" />
                <button
                  type="button"
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      images: prev.images.filter((_, i) => i !== idx)
                    }))
                  }
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 text-rose-300 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                  title={pick('Xóa ảnh', 'Remove image')}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Markdown Editor or Rendered View */}
        {previewMode ? (
          <div className="select-text">{renderMarkdownBlocks(data.markdown)}</div>
        ) : (
          <textarea
            value={data.markdown}
            onChange={(e) => setData((prev) => ({ ...prev, markdown: e.target.value }))}
            placeholder={pick(
              'Dán đề bài, ghi chú thuật toán, hoặc dán ảnh trực tiếp (Cmd+V)...',
              'Paste problem statement, complexity notes, or screenshots (Cmd+V)...'
            )}
            style={{
              backgroundColor: 'var(--bg-panel-alt)',
              color: 'var(--text-primary)'
            }}
            className="w-full min-h-[210px] p-3 rounded-xl text-xs leading-relaxed outline-none resize-y font-mono select-text"
          />
        )}

        {/* Smart Extracted Samples Banner — Borderless */}
        {detectedSamples.length > 0 && (
          <div
            style={{ backgroundColor: 'var(--bg-active)' }}
            className="p-2.5 rounded-xl space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
                <Sparkles size={12} />
                {pick(
                  `Tìm thấy ${detectedSamples.length} Sample trong đề bài`,
                  `Found ${detectedSamples.length} sample${detectedSamples.length > 1 ? 's' : ''} in notes`
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  detectedSamples.forEach((s, idx) => {
                    onSendSampleToTests(s.input, s.expected, `Sample #${idx + 1}`);
                  });
                }}
                style={{ backgroundColor: 'var(--accent-primary)' }}
                className="px-2.5 py-1 rounded-full text-white text-[10px] font-bold flex items-center gap-1 btn-lift"
              >
                <FlaskConical size={11} />
                <span>{pick('Đưa vào Tests', 'Send to Tests')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Quick Manual Sample -> Tests Sender — Borderless */}
        <div
          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
          className="p-2.5 rounded-xl space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
              {pick('Gửi nhanh Sample sang tab Tests', 'Quick-send Sample to Tests')}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!data.quickInput.trim() && !data.quickExpected.trim()) return;
                onSendSampleToTests(data.quickInput, data.quickExpected);
                setData((prev) => ({ ...prev, quickInput: '', quickExpected: '' }));
              }}
              disabled={!data.quickInput.trim() && !data.quickExpected.trim()}
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="px-2.5 py-1 rounded-full text-white text-[10px] font-bold disabled:opacity-40 flex items-center gap-1"
            >
              <FlaskConical size={11} />
              <span>{pick('Thêm Test', 'Add Test')}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <textarea
              value={data.quickInput}
              onChange={(e) => setData((prev) => ({ ...prev, quickInput: e.target.value }))}
              placeholder="Sample Input..."
              rows={3}
              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
              className="w-full p-2 rounded-lg text-[11px] font-mono outline-none resize-none select-text"
            />
            <textarea
              value={data.quickExpected}
              onChange={(e) => setData((prev) => ({ ...prev, quickExpected: e.target.value }))}
              placeholder="Expected Output..."
              rows={3}
              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
              className="w-full p-2 rounded-lg text-[11px] font-mono outline-none resize-none select-text"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
