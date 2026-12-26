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
  ScanText,
  Images
} from 'lucide-react';
import { useI18n } from '../../utils/i18n';
import {
  isNativeIpadBridgeAvailable,
  pickImageAndRecognizeTextNative,
  scanNativeDocumentText
} from '../../utils/nativeIpadBridge';
import { hapticSuccess } from '../../utils/iosNative';
import { parseSamplesFromText } from '../../utils/ojSampleParser';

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
  return parseSamplesFromText(md).map((s) => ({
    input: s.input,
    expected: s.expectedOutput
  }));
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

  const handleNativeAlbumOcr = useCallback(async () => {
    if (isScanningOcr) return;
    setIsScanningOcr(true);
    try {
      const result = await pickImageAndRecognizeTextNative();
      if (!result || !result.picked) return;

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
          const header = pick('## Đề bài trích từ Ảnh (Vision OCR)', '## Extracted from Photo (Vision OCR)');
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

  const renderInlineMd = (line: string): React.ReactNode => {
    const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return tokens.map((tok, idx) => {
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
        return (
          <code
            key={idx}
            style={{
              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel))',
              color: 'var(--accent-primary)'
            }}
            className="px-1.5 py-0.5 rounded-md font-mono text-[11px] font-semibold"
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
        return (
          <strong key={idx} className="font-bold" style={{ color: 'var(--text-primary)' }}>
            {tok.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={idx}>{tok}</React.Fragment>;
    });
  };

  // Minimal safe markdown renderer for clean borderless preview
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
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 75%, var(--bg-panel))'
              }}
              className="my-2.5 p-3 rounded-[16px] font-mono text-[11.5px] overflow-x-auto leading-relaxed"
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
          <h3 key={i} className="text-[12.5px] font-bold mt-3 mb-1 tracking-tight">
            {renderInlineMd(line.slice(4))}
          </h3>
        );
      } else if (line.startsWith('## ')) {
        nodes.push(
          <h2 key={i} className="text-[14px] font-bold mt-3.5 mb-1 tracking-tight">
            {renderInlineMd(line.slice(3))}
          </h2>
        );
      } else if (line.startsWith('# ')) {
        nodes.push(
          <h1 key={i} className="text-[16px] font-extrabold mt-0.5 mb-2 tracking-[-0.02em]">
            {renderInlineMd(line.slice(2))}
          </h1>
        );
      } else if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
        nodes.push(
          <div key={i} className="flex gap-2 text-[12.5px] leading-relaxed my-1 pl-1">
            <span style={{ color: 'var(--accent-primary)' }} className="font-bold">•</span>
            <span>{renderInlineMd(line.trim().slice(2))}</span>
          </div>
        );
      } else if (!line.trim()) {
        nodes.push(<div key={i} className="h-2" />);
      } else {
        nodes.push(
          <p key={i} className="text-[12.5px] leading-relaxed my-0.5" style={{ color: 'var(--text-secondary)' }}>
            {renderInlineMd(line)}
          </p>
        );
      }
    });

    return nodes;
  };

  return (
    <div
      style={{
        background:
          'radial-gradient(360px circle at 88% 2%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className="h-full flex flex-col overflow-hidden"
      onPaste={handlePaste}
    >
      {/* Borderless Sculpted Header */}
      <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{
              background:
                'radial-gradient(28px circle at 30% 25%, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 75%), var(--bg-panel-alt)',
              color: 'var(--accent-primary)'
            }}
            className="w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0"
          >
            <FileText size={15} />
          </div>
          <span className="text-[13.5px] font-bold tracking-tight truncate">
            {pick('Đề bài & Ghi chú', 'Problem & Notes')}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {nativeOcrAvailable && (
            <>
              <button
                type="button"
                disabled={isScanningOcr}
                onClick={() => void handleNativeOcrScan()}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                  color: 'var(--accent-primary)'
                }}
                className="h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                title={pick('Chụp & quét chữ đề bài từ giấy/bảng bằng Apple VisionKit (Offline OCR)', 'Scan problem statement from paper/board via Apple VisionKit OCR')}
              >
                <ScanText size={11.5} />
                <span>{isScanningOcr ? pick('Quét...', 'Scan...') : 'OCR'}</span>
              </button>
              <button
                type="button"
                disabled={isScanningOcr}
                onClick={() => void handleNativeAlbumOcr()}
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  color: 'var(--text-secondary)'
                }}
                className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all disabled:opacity-50"
                title={pick('Chọn ảnh từ Thư viện & tách chữ đề bài Offline (Apple Vision)', 'Pick photo from Album & extract text offline (Apple Vision)')}
              >
                <Images size={12.5} />
              </button>
            </>
          )}

          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="p-0.5 rounded-full inline-flex items-center gap-0.5"
          >
            <button
              type="button"
              onClick={() => setPreviewMode(false)}
              style={
                !previewMode
                  ? { backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }
                  : { color: 'var(--text-secondary)' }
              }
              className={`h-6 px-2.5 rounded-full text-[10.5px] flex items-center gap-1 transition-all ${
                !previewMode ? 'font-bold shadow-sm' : 'font-medium opacity-75 hover:opacity-100'
              }`}
            >
              <Edit3 size={10.5} />
              <span>{pick('Sửa', 'Edit')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode(true)}
              style={
                previewMode
                  ? { backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }
                  : { color: 'var(--text-secondary)' }
              }
              className={`h-6 px-2.5 rounded-full text-[10.5px] flex items-center gap-1 transition-all ${
                previewMode ? 'font-bold shadow-sm' : 'font-medium opacity-75 hover:opacity-100'
              }`}
            >
              <Eye size={10.5} />
              <span>{pick('Xem', 'View')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={pick('Chèn ảnh đề bài (hoặc dán Ctrl+V / Cmd+V)', 'Attach problem image (or paste Ctrl+V / Cmd+V)')}
          >
            <ImagePlus size={13} />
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
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
          >
            <X size={13.5} />
          </button>
        </div>
      </div>

      {/* Scrollable Body with Soft Top Feather */}
      <div
        style={{
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.72) 8px, black 16px, black 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.72) 8px, black 16px, black 100%)'
        }}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 pt-2 pb-4 space-y-3"
      >
        {/* Attached Problem Screenshots */}
        {data.images.length > 0 && (
          <div className="space-y-2">
            {data.images.map((src, idx) => (
              <div
                key={idx}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 70%, var(--bg-panel-alt))',
                  boxShadow: '0 12px 28px -16px rgba(0, 0, 0, 0.5)'
                }}
                className="relative group rounded-[18px] overflow-hidden p-1.5"
              >
                <img src={src} alt={`Attachment ${idx + 1}`} className="w-full h-auto max-h-56 object-contain rounded-[14px]" />
                <button
                  type="button"
                  onClick={() =>
                    setData((prev) => ({
                      ...prev,
                      images: prev.images.filter((_, i) => i !== idx)
                    }))
                  }
                  className="absolute top-3 right-3 w-7 h-7 rounded-full bg-black/70 backdrop-blur-md text-rose-300 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-rose-500 hover:text-white transition-all flex items-center justify-center"
                  title={pick('Xóa ảnh', 'Remove image')}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Markdown Editor or Borderless Rendered Reading Card */}
        {previewMode ? (
          <div
            style={{
              backgroundColor: 'var(--bg-panel-alt)',
              boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
            }}
            className="arena-problem-swap p-4 rounded-[20px] select-text"
          >
            {renderMarkdownBlocks(data.markdown)}
          </div>
        ) : (
          <textarea
            value={data.markdown}
            onChange={(e) => setData((prev) => ({ ...prev, markdown: e.target.value }))}
            placeholder={pick(
              'Dán đề bài, ghi chú thuật toán, hoặc dán ảnh trực tiếp (Cmd+V)...',
              'Paste problem statement, complexity notes, or screenshots (Cmd+V)...'
            )}
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 58%, var(--bg-panel-alt))',
              color: 'var(--text-primary)'
            }}
            className="w-full min-h-[220px] p-3.5 rounded-[20px] text-[12px] leading-[1.65] outline-none resize-y font-mono select-text placeholder:opacity-50"
          />
        )}

        {/* Smart Extracted Samples Banner — Borderless Aurora Card */}
        {detectedSamples.length > 0 && (
          <div
            style={{
              background:
                'radial-gradient(200px circle at 10% 50%, color-mix(in srgb, var(--accent-primary) 20%, transparent), transparent 72%), var(--bg-panel-alt)',
              boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
            }}
            className="p-3 rounded-[20px] flex items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))',
                  color: 'var(--accent-primary)'
                }}
                className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
              >
                <Sparkles size={13} />
              </span>
              <span className="text-[11.5px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {pick(
                  `Tìm thấy ${detectedSamples.length} Sample trong đề`,
                  `Found ${detectedSamples.length} sample${detectedSamples.length > 1 ? 's' : ''}`
                )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                detectedSamples.forEach((s, idx) => {
                  onSendSampleToTests(s.input, s.expected, `Sample #${idx + 1}`);
                });
                hapticSuccess();
              }}
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: '#FFFFFF',
                boxShadow: '0 8px 18px -8px var(--accent-glow)'
              }}
              className="arena-sheen-card h-7 px-3 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0 overflow-hidden"
            >
              <FlaskConical size={11} />
              <span>{pick('Đưa vào Tests', 'Send to Tests')}</span>
            </button>
          </div>
        )}

        {/* Quick Manual Sample -> Tests Sender — Borderless Bento Card */}
        <div
          style={{
            backgroundColor: 'var(--bg-panel-alt)',
            boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
          }}
          className="p-3.5 rounded-[20px] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {pick('Gửi nhanh Sample sang Tests', 'Quick Sample → Tests')}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!data.quickInput.trim() && !data.quickExpected.trim()) return;
                onSendSampleToTests(data.quickInput, data.quickExpected);
                setData((prev) => ({ ...prev, quickInput: '', quickExpected: '' }));
                hapticSuccess();
              }}
              disabled={!data.quickInput.trim() && !data.quickExpected.trim()}
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: '#FFFFFF'
              }}
              className="h-7 px-3 rounded-full text-[10.5px] font-bold disabled:opacity-40 inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
            >
              <FlaskConical size={11} />
              <span>{pick('Thêm Test', 'Add Test')}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <div
                className="text-[9.5px] font-bold uppercase tracking-wider px-1 opacity-60"
                style={{ color: 'var(--text-secondary)' }}
              >
                Input
              </div>
              <textarea
                value={data.quickInput}
                onChange={(e) => setData((prev) => ({ ...prev, quickInput: e.target.value }))}
                placeholder="Sample Input..."
                rows={3}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                  color: 'var(--text-primary)'
                }}
                className="w-full p-2.5 rounded-[14px] text-[11px] font-mono outline-none resize-none select-text placeholder:opacity-50"
              />
            </div>
            <div className="space-y-1">
              <div
                className="text-[9.5px] font-bold uppercase tracking-wider px-1 opacity-60"
                style={{ color: 'var(--text-secondary)' }}
              >
                Expected
              </div>
              <textarea
                value={data.quickExpected}
                onChange={(e) => setData((prev) => ({ ...prev, quickExpected: e.target.value }))}
                placeholder="Expected Output..."
                rows={3}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                  color: 'var(--text-primary)'
                }}
                className="w-full p-2.5 rounded-[14px] text-[11px] font-mono outline-none resize-none select-text placeholder:opacity-50"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
