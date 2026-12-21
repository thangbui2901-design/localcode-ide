import React, { useMemo, useState } from 'react';
import { BookOpen, Check, Copy, PictureInPicture2, X } from 'lucide-react';
import { WorkspaceFile } from '../types/ide';
import { useI18n } from '../utils/i18n';

interface MarkdownPreviewPaneProps {
  file: WorkspaceFile;
  files: WorkspaceFile[];
  onClose: () => void;
  onPopOutPip?: () => void;
  isPip?: boolean;
}

function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^(https?:|mailto:|#)/i.test(trimmed)) return trimmed;
  if (/^data:image\//i.test(trimmed)) return trimmed;
  return '#';
}

function resolveWorkspaceImage(rawSrc: string, currentPath: string, files: WorkspaceFile[]): string {
  const trimmed = rawSrc.trim();
  if (/^(https?:|data:image\/)/i.test(trimmed)) return trimmed;
  const slash = currentPath.lastIndexOf('/');
  const baseDir = slash >= 0 ? currentPath.slice(0, slash) : '';
  const cleaned = trimmed.replace(/^\.\//, '');
  const candidate = baseDir ? `${baseDir}/${cleaned}` : cleaned;
  const match = files.find((f) => f.path === candidate || f.path === cleaned);
  if (match && match.content.startsWith('data:image/')) {
    return match.content;
  }
  return '';
}

function renderInline(
  text: string,
  currentPath: string,
  files: WorkspaceFile[],
  keyPrefix: string
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match inline code, images, links, bold, italic, strikethrough
  const tokenRe =
    /(`[^`]+`)|(!\[([^\]]*)\]\(([^)]+)\))|(\[([^\]]+)\]\(([^)]+)\))|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(~~([^~]+)~~)|(\*([^*]+)\*)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const key = `${keyPrefix}-${idx++}`;
    if (match[1]) {
      nodes.push(
        <code
          key={key}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--accent-primary)' }}
          className="px-1.5 py-0.5 rounded-md font-mono text-[0.88em]"
        >
          {match[1].slice(1, -1)}
        </code>
      );
    } else if (match[2]) {
      const alt = match[3] || '';
      const src = resolveWorkspaceImage(match[4] || '', currentPath, files);
      if (src) {
        nodes.push(
          <img
            key={key}
            src={src}
            alt={alt}
            className="max-w-full rounded-xl my-2 inline-block"
          />
        );
      } else {
        nodes.push(
          <span key={key} className="text-xs opacity-65 italic">
            [{alt || 'image'}]
          </span>
        );
      }
    } else if (match[5]) {
      const label = match[6];
      const href = sanitizeUrl(match[7]);
      nodes.push(
        <a
          key={key}
          href={href}
          target={href.startsWith('#') ? undefined : '_blank'}
          rel="noreferrer"
          style={{ color: 'var(--accent-primary)' }}
          className="underline underline-offset-2 hover:brightness-110"
        >
          {label}
        </a>
      );
    } else if (match[8] || match[10]) {
      nodes.push(
        <strong key={key} className="font-bold">
          {match[9] || match[11]}
        </strong>
      );
    } else if (match[12]) {
      nodes.push(
        <del key={key} className="opacity-65 line-through">
          {match[13]}
        </del>
      );
    } else if (match[14]) {
      nodes.push(
        <em key={key} className="italic">
          {match[15]}
        </em>
      );
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

const CodeBlockView: React.FC<{ language: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div
      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
      className="my-3 rounded-2xl overflow-hidden"
    >
      <div
        style={{ backgroundColor: 'color-mix(in srgb, var(--text-primary) 5%, transparent)' }}
        className="px-3 py-1.5 flex items-center justify-between text-[10.5px]"
      >
        <span className="font-mono font-semibold uppercase opacity-65" style={{ color: 'var(--text-secondary)' }}>
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(code);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          }}
          style={{ color: copied ? '#10B981' : 'var(--text-secondary)' }}
          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors"
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12.5px] leading-relaxed font-mono select-text">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownPreviewPane: React.FC<MarkdownPreviewPaneProps> = ({
  file,
  files,
  onClose,
  onPopOutPip,
  isPip = false
}) => {
  const { pick } = useI18n();

  const renderedBlocks = useMemo(() => {
    const lines = file.content.replace(/\r\n?/g, '\n').split('\n');
    const blocks: React.ReactNode[] = [];
    let i = 0;
    let blockKey = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Fenced code block
      const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+-]*)/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || '';
        const buf: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          buf.push(lines[i]);
          i++;
        }
        i++; // skip closing fence
        blocks.push(<CodeBlockView key={`code-${blockKey++}`} language={lang} code={buf.join('\n')} />);
        continue;
      }

      // Horizontal rule
      if (/^([-*_])\1{2,}$/.test(trimmed)) {
        blocks.push(
          <hr
            key={`hr-${blockKey++}`}
            style={{ backgroundColor: 'color-mix(in srgb, var(--text-primary) 10%, transparent)' }}
            className="my-5 h-px border-0"
          />
        );
        i++;
        continue;
      }

      // Heading
      const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const content = renderInline(headingMatch[2], file.path, files, `h-${blockKey}`);
        const sizeClass =
          level === 1
            ? 'text-[22px] font-extrabold mt-5 mb-2.5 tracking-tight'
            : level === 2
              ? 'text-[18px] font-bold mt-5 mb-2 tracking-tight'
              : level === 3
                ? 'text-[15.5px] font-bold mt-4 mb-1.5'
                : 'text-[14px] font-semibold mt-3 mb-1';
        blocks.push(
          <div key={`h-${blockKey++}`} className={sizeClass} style={{ color: 'var(--text-primary)' }}>
            {content}
          </div>
        );
        i++;
        continue;
      }

      // Markdown Table
      if (
        trimmed.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
      ) {
        const splitRow = (r: string) =>
          r
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim());

        const headers = splitRow(line);
        i += 2; // skip header + separator
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(splitRow(lines[i]));
          i++;
        }

        const k = blockKey++;
        blocks.push(
          <div
            key={`tbl-${k}`}
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="my-3 rounded-2xl overflow-x-auto"
          >
            <table className="w-full text-left text-[12.5px] border-collapse">
              <thead>
                <tr style={{ backgroundColor: 'color-mix(in srgb, var(--text-primary) 6%, transparent)' }}>
                  {headers.map((h, hi) => (
                    <th key={hi} className="px-3 py-2 font-bold">
                      {renderInline(h, file.path, files, `th-${k}-${hi}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, ri) => (
                  <tr
                    key={ri}
                    style={{
                      borderTop: '1px solid color-mix(in srgb, var(--text-primary) 7%, transparent)'
                    }}
                  >
                    {headers.map((_, ci) => (
                      <td key={ci} className="px-3 py-2 align-top">
                        {renderInline(row[ci] || '', file.path, files, `td-${k}-${ri}-${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        const k = blockKey++;
        blocks.push(
          <blockquote
            key={`bq-${k}`}
            style={{
              backgroundColor: 'var(--bg-panel-alt)',
              borderLeft: '3px solid var(--accent-primary)',
              color: 'var(--text-secondary)'
            }}
            className="my-3 px-3.5 py-2.5 rounded-r-2xl text-[13px] leading-relaxed space-y-1"
          >
            {quoteLines.map((ql, qi) => (
              <div key={qi}>{renderInline(ql, file.path, files, `bq-${k}-${qi}`)}</div>
            ))}
          </blockquote>
        );
        continue;
      }

      // Unordered / Task List
      if (/^[-*+]\s+/.test(trimmed)) {
        const items: Array<{ checked?: boolean; text: string }> = [];
        while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
          const rawItem = lines[i].trim().replace(/^[-*+]\s+/, '');
          const taskMatch = rawItem.match(/^\[([ xX])\]\s+(.*)$/);
          if (taskMatch) {
            items.push({ checked: taskMatch[1].toLowerCase() === 'x', text: taskMatch[2] });
          } else {
            items.push({ text: rawItem });
          }
          i++;
        }
        const k = blockKey++;
        blocks.push(
          <ul key={`ul-${k}`} className="my-2.5 space-y-1.5 pl-1 text-[13.5px] leading-relaxed">
            {items.map((item, ii) => (
              <li key={ii} className="flex items-start gap-2">
                {item.checked !== undefined ? (
                  <span
                    style={{
                      backgroundColor: item.checked ? 'var(--accent-primary)' : 'var(--bg-panel-alt)',
                      color: '#FFFFFF'
                    }}
                    className="mt-1 w-4 h-4 rounded flex items-center justify-center shrink-0"
                  >
                    {item.checked && <Check size={10} strokeWidth={3} />}
                  </span>
                ) : (
                  <span
                    className="mt-2 w-1.5 h-1.5 rounded-full shrink-0 opacity-60"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <span className={item.checked ? 'opacity-70 line-through' : ''}>
                  {renderInline(item.text, file.path, files, `li-${k}-${ii}`)}
                </span>
              </li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered List
      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i++;
        }
        const k = blockKey++;
        blocks.push(
          <ol key={`ol-${k}`} className="my-2.5 space-y-1.5 pl-5 list-decimal text-[13.5px] leading-relaxed">
            {items.map((item, ii) => (
              <li key={ii}>{renderInline(item, file.path, files, `oli-${k}-${ii}`)}</li>
            ))}
          </ol>
        );
        continue;
      }

      // Paragraph
      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^(#{1,6}\s|```|[-*+]\s|\d+\.\s|>|([-*_])\2{2,}$)/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      const k = blockKey++;
      blocks.push(
        <p key={`p-${k}`} className="my-2.5 text-[13.5px] leading-relaxed">
          {renderInline(paraLines.join(' '), file.path, files, `p-${k}`)}
        </p>
      );
    }

    return blocks;
  }, [file.content, file.path, files]);

  return (
    <div
      style={{ backgroundColor: isPip ? 'transparent' : 'var(--bg-panel)', color: 'var(--text-primary)' }}
      className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
    >
      {!isPip && (
        <div
          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
          className="h-9 px-3 flex items-center justify-between gap-2 shrink-0"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen size={13} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
            <span className="text-[11.5px] font-bold truncate">
              {pick('Xem trước Markdown', 'Markdown Preview')} · {file.name}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {onPopOutPip && (
              <button
                type="button"
                onClick={onPopOutPip}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                title={pick('Tách thành cửa sổ nổi (PiP)', 'Pop out as floating window (PiP)')}
              >
                <PictureInPicture2 size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{ color: 'var(--text-secondary)' }}
              className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              title={pick('Đóng xem trước Markdown', 'Close Markdown Preview')}
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 py-4 select-text">
        <article className="max-w-[740px] mx-auto">
          {renderedBlocks.length > 0 ? (
            renderedBlocks
          ) : (
            <p className="text-xs opacity-60 italic" style={{ color: 'var(--text-secondary)' }}>
              {pick('Tệp Markdown đang trống...', 'Markdown document is empty...')}
            </p>
          )}
        </article>
      </div>
    </div>
  );
};
