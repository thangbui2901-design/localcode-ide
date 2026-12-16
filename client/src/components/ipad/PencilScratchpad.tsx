import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PenTool,
  Highlighter,
  Eraser,
  ArrowUpRight,
  Undo2,
  Redo2,
  Trash2,
  Download,
  Grid,
  X,
  Hand,
  Sparkles
} from 'lucide-react';
import { useI18n } from '../../utils/i18n';
import {
  isNativeIpadBridgeAvailable,
  openNativePencilKitScratchpad
} from '../../utils/nativeIpadBridge';

interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
}

interface Stroke {
  tool: 'pen' | 'highlighter' | 'eraser' | 'arrow';
  color: string;
  size: number;
  points: StrokePoint[];
}

type PaperStyle = 'dots' | 'grid' | 'blank';

interface PencilScratchpadProps {
  projectKey: string;
  onClose: () => void;
  onExportToast?: (msg: string) => void;
  onAskAiWithSketch?: (imageDataUrl: string, thumbUrl: string) => void;
}

const PEN_COLORS = [
  { id: 'sky', value: '#38BDF8', label: 'Xanh dương' },
  { id: 'emerald', value: '#34D399', label: 'Xanh ngọc' },
  { id: 'amber', value: '#FBBF24', label: 'Vàng' },
  { id: 'rose', value: '#FB7185', label: 'Đỏ hồng' },
  { id: 'violet', value: '#C084FC', label: 'Tím' },
  { id: 'ink', value: 'auto', label: 'Mực chuẩn' }
];

const SIZES = [2, 4, 7];

function storageKeyFor(projectKey: string): string {
  return `localcode.ipad.scratchpad.v1::${projectKey || 'default'}`;
}

function pencilKitStorageKeyFor(projectKey: string): string {
  return `localcode.ipad.pencilkit.v1::${projectKey || 'default'}`;
}

export const PencilScratchpad: React.FC<PencilScratchpadProps> = ({
  projectKey,
  onClose,
  onExportToast,
  onAskAiWithSketch
}) => {
  const { pick } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [tool, setTool] = useState<'pen' | 'highlighter' | 'eraser' | 'arrow'>('pen');
  const [color, setColor] = useState<string>('#38BDF8');
  const [size, setSize] = useState<number>(3);
  const [paper, setPaper] = useState<PaperStyle>('dots');
  const [pencilOnly, setPencilOnly] = useState<boolean>(false);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redoStack, setRedoStack] = useState<Stroke[]>([]);
  const [pkDrawingBase64, setPkDrawingBase64] = useState<string | null>(null);
  const [pkPreviewUrl, setPkPreviewUrl] = useState<string | null>(null);
  const hasNativePencilKit = isNativeIpadBridgeAvailable();

  const activeStrokeRef = useRef<Stroke | null>(null);
  const isDrawingRef = useRef(false);

  // Load strokes & PencilKit vector data whenever projectKey changes
  useEffect(() => {
    try {
      const pkRaw = localStorage.getItem(pencilKitStorageKeyFor(projectKey));
      if (pkRaw) {
        const pkParsed = JSON.parse(pkRaw) as { drawingBase64?: string; imageBase64?: string };
        setPkDrawingBase64(pkParsed.drawingBase64 || null);
        setPkPreviewUrl(pkParsed.imageBase64 || null);
      } else {
        setPkDrawingBase64(null);
        setPkPreviewUrl(null);
      }
    } catch {
      setPkDrawingBase64(null);
      setPkPreviewUrl(null);
    }

    try {
      const raw = localStorage.getItem(storageKeyFor(projectKey));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setStrokes(parsed);
          setRedoStack([]);
          return;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    setStrokes([]);
    setRedoStack([]);
  }, [projectKey]);

  const handleOpenNativePencilKit = async () => {
    try {
      const isDark = document.documentElement.classList.contains('dark');
      const res = await openNativePencilKitScratchpad({
        title: pick('Bảng nháp Apple Pencil', 'Apple Pencil Scratchpad'),
        drawingBase64: pkDrawingBase64 || undefined,
        isDark
      });
      if (!res || !res.saved) return;
      const nextDrawing = res.drawingBase64 || null;
      const nextImage = res.imageBase64 || null;
      setPkDrawingBase64(nextDrawing);
      setPkPreviewUrl(nextImage);
      try {
        if (nextDrawing || nextImage) {
          localStorage.setItem(
            pencilKitStorageKeyFor(projectKey),
            JSON.stringify({ drawingBase64: nextDrawing, imageBase64: nextImage })
          );
        } else {
          localStorage.removeItem(pencilKitStorageKeyFor(projectKey));
        }
      } catch {
        // ignore storage quota
      }
      if (nextImage) {
        onExportToast?.(pick('Đã lưu bản vẽ Apple PencilKit', 'Saved Apple PencilKit sketch'));
      }
    } catch {
      onExportToast?.(pick('Không thể mở Apple PencilKit trên thiết bị này', 'PencilKit unavailable on this device'));
    }
  };

  // Debounced auto-save strokes
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKeyFor(projectKey), JSON.stringify(strokes));
      } catch {
        // quota exceeded
      }
    }, 220);
    return () => window.clearTimeout(t);
  }, [strokes, projectKey]);

  const resolveInkColor = useCallback((strokeColor: string): string => {
    if (strokeColor !== 'auto') return strokeColor;
    const computed = getComputedStyle(document.documentElement)
      .getPropertyValue('--text-primary')
      .trim();
    return computed || '#F1F5F9';
  }, []);

  const drawSingleStroke = useCallback(
    (ctx: CanvasRenderingContext2D, s: Stroke) => {
      if (!s.points.length) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (s.tool === 'eraser') {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = 'rgba(0,0,0,1)';
        ctx.lineWidth = s.size * 4.5;
      } else if (s.tool === 'highlighter') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = resolveInkColor(s.color);
        ctx.lineWidth = s.size * 5.2;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = resolveInkColor(s.color);
        ctx.lineWidth = s.size;
      }

      if (s.tool === 'arrow') {
        const start = s.points[0];
        const end = s.points[s.points.length - 1];
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        // Arrowhead
        const angle = Math.atan2(end.y - start.y, end.x - start.x);
        const headLen = Math.max(10, s.size * 3.2);
        ctx.beginPath();
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - headLen * Math.cos(angle - Math.PI / 6),
          end.y - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(end.x, end.y);
        ctx.lineTo(
          end.x - headLen * Math.cos(angle + Math.PI / 6),
          end.y - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (s.points.length === 1) {
        const pt = s.points[0];
        ctx.fillStyle = ctx.strokeStyle as string;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1, ctx.lineWidth / 2), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      // Smooth quadratic curve with subtle Apple Pencil pressure variation
      for (let i = 1; i < s.points.length; i++) {
        const prev = s.points[i - 1];
        const curr = s.points[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;

        if (s.tool === 'pen') {
          const pressureFactor = 0.6 + Math.min(1.4, Math.max(0.2, curr.pressure)) * 0.85;
          ctx.lineWidth = Math.max(1, s.size * pressureFactor);
        }

        ctx.beginPath();
        if (i === 1) {
          ctx.moveTo(prev.x, prev.y);
        } else {
          const prev2 = s.points[i - 2];
          ctx.moveTo((prev2.x + prev.x) / 2, (prev2.y + prev.y) / 2);
        }
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        ctx.stroke();
      }
      ctx.restore();
    },
    [resolveInkColor]
  );

  const redrawAll = useCallback(
    (extraStroke?: Stroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr);

      for (const s of strokes) {
        drawSingleStroke(ctx, s);
      }
      if (extraStroke) {
        drawSingleStroke(ctx, extraStroke);
      }
      ctx.restore();
    },
    [strokes, drawSingleStroke]
  );

  // Sync canvas dimensions on container resize
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      redrawAll(activeStrokeRef.current);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [redrawAll]);

  useEffect(() => {
    redrawAll(activeStrokeRef.current);
  }, [strokes, redrawAll]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      pressure
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pencilOnly && e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getPoint(e);
    activeStrokeRef.current = {
      tool,
      color,
      size,
      points: [pt]
    };
    redrawAll(activeStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    if (pencilOnly && e.pointerType === 'touch') return;
    const pt = getPoint(e);
    const pts = activeStrokeRef.current.points;
    if (activeStrokeRef.current.tool === 'arrow') {
      activeStrokeRef.current.points = [pts[0], pt];
    } else {
      const last = pts[pts.length - 1];
      const distSq = (pt.x - last.x) ** 2 + (pt.y - last.y) ** 2;
      if (distSq < 2.2) return;
      pts.push(pt);
    }
    redrawAll(activeStrokeRef.current);
  };

  const finishStroke = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, finished]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    setStrokes((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setStrokes((s) => [...s, last]);
      return prev.slice(0, -1);
    });
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width;
    exportCanvas.height = canvas.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg-panel').trim() || '#0E1426';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ctx.drawImage(canvas, 0, 0);

    const a = document.createElement('a');
    a.href = exportCanvas.toDataURL('image/png');
    a.download = `scratchpad-${(projectKey || 'algo').replace(/[^a-z0-9_-]/gi, '_')}.png`;
    a.click();
    onExportToast?.(pick('Đã xuất ảnh bảng nháp thuật toán', 'Exported scratchpad PNG'));
  };

  const handleSendToAi = () => {
    if (!onAskAiWithSketch) return;
    if (pkPreviewUrl) {
      onAskAiWithSketch(pkPreviewUrl, pkPreviewUrl);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return;

    const themeEl = canvas.closest('[data-ui-theme]') || document.documentElement;
    const bg = getComputedStyle(themeEl).getPropertyValue('--bg-panel').trim() || '#0D0E13';

    // 768px giúp Gemini Vision đọc nét bút siêu nhanh (~3x ít token ảnh hơn 1280px) mà vẫn cực rõ
    const maxDim = 768;
    const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
    const w = Math.max(1, Math.round(canvas.width * scale));
    const h = Math.max(1, Math.round(canvas.height * scale));
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(canvas, 0, 0, w, h);
    const jpegUrl = out.toDataURL('image/jpeg', 0.82);

    const thumbMax = 200;
    const tScale = Math.min(1, thumbMax / Math.max(w, h));
    const tCanvas = document.createElement('canvas');
    tCanvas.width = Math.max(1, Math.round(w * tScale));
    tCanvas.height = Math.max(1, Math.round(h * tScale));
    const tCtx = tCanvas.getContext('2d');
    let thumbUrl = jpegUrl;
    if (tCtx) {
      tCtx.fillStyle = bg;
      tCtx.fillRect(0, 0, tCanvas.width, tCanvas.height);
      tCtx.drawImage(out, 0, 0, tCanvas.width, tCanvas.height);
      thumbUrl = tCanvas.toDataURL('image/jpeg', 0.74);
    }

    onAskAiWithSketch(jpegUrl, thumbUrl);
  };

  const paperBgStyle: React.CSSProperties =
    paper === 'dots'
      ? {
          backgroundImage: 'radial-gradient(var(--border-subtle) 1.35px, transparent 1.35px)',
          backgroundSize: '20px 20px'
        }
      : paper === 'grid'
        ? {
            backgroundImage:
              'linear-gradient(to right, var(--border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px)',
            backgroundSize: '22px 22px'
          }
        : {};

  return (
    <div
      style={{
        background:
          'radial-gradient(360px circle at 86% 2%, color-mix(in srgb, var(--accent-primary) 11%, transparent), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className="h-full flex flex-col overflow-hidden select-none"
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
            <PenTool size={15} />
          </div>
          <span className="text-[13.5px] font-bold tracking-tight truncate">
            {pick('Bảng nháp', 'Scratchpad')}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasNativePencilKit && (
            <button
              type="button"
              onClick={() => void handleOpenNativePencilKit()}
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: '#FFFFFF',
                boxShadow: '0 8px 18px -8px var(--accent-glow)'
              }}
              className="arena-sheen-card h-7 px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0 overflow-hidden"
              title={pick('Mở Apple PencilKit gốc của iPadOS (độ trễ 0ms)', 'Open native iPadOS Apple PencilKit (0ms latency)')}
            >
              <PenTool size={11} />
              <span>PencilKit</span>
            </button>
          )}
          {onAskAiWithSketch && (
            <button
              type="button"
              onClick={handleSendToAi}
              disabled={strokes.length === 0 && !pkPreviewUrl}
              style={{
                backgroundColor:
                  strokes.length > 0 || pkPreviewUrl
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                    : 'var(--bg-panel-alt)',
                color: strokes.length > 0 || pkPreviewUrl ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="arena-sheen-card h-7 px-2.5 rounded-full text-[10.5px] font-bold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-40 overflow-hidden"
              title={pick('Gửi trực tiếp hình vẽ trên bảng nháp sang Trợ lý AI phân tích', 'Send sketch directly to AI Assistant')}
            >
              <Sparkles size={11.5} />
              <span>{pick('Hỏi AI', 'Ask AI')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setPencilOnly((v) => !v)}
            style={{
              backgroundColor: pencilOnly
                ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                : 'var(--bg-panel-alt)',
              color: pencilOnly ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold flex items-center gap-1 hover:text-[var(--text-primary)] active:scale-95 transition-all"
            title={pick('Bật chống chạm lòng bàn tay (chỉ nhận Apple Pencil)', 'Palm rejection (Apple Pencil only)')}
          >
            <Hand size={11} />
            <span className="hidden sm:inline">
              {pencilOnly ? pick('Chỉ Pencil', 'Pencil') : pick('Bút & Tay', 'Touch')}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setPaper((p) => (p === 'dots' ? 'grid' : p === 'grid' ? 'blank' : 'dots'))
            }
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={`${pick('Nền giấy', 'Paper')}: ${
              paper === 'dots'
                ? pick('Chấm bi', 'Dots')
                : paper === 'grid'
                  ? pick('Ô vuông', 'Grid')
                  : pick('Trống', 'Blank')
            }`}
          >
            <Grid size={12.5} />
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={pick('Xuất ảnh PNG', 'Export PNG')}
          >
            <Download size={12.5} />
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={pick('Đóng bảng nháp', 'Close scratchpad')}
          >
            <X size={13.5} />
          </button>
        </div>
      </div>

      {/* Borderless Sculpted Floating Tools Palette */}
      <div className="px-3 pb-2.5 shrink-0">
        <div
          style={{
            backgroundColor: 'var(--bg-panel-alt)',
            boxShadow: '0 10px 26px -16px rgba(0, 0, 0, 0.45)'
          }}
          className="px-2.5 py-2 rounded-[18px] flex items-center justify-between gap-2 flex-wrap"
        >
          {/* Drawing Tool Segmented Pill */}
          <div
            style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))' }}
            className="flex items-center gap-0.5 p-0.5 rounded-full"
          >
            {[
              { id: 'pen' as const, icon: PenTool, label: pick('Bút vẽ', 'Pen') },
              { id: 'arrow' as const, icon: ArrowUpRight, label: pick('Mũi tên / Cây / Đồ thị', 'Arrow / Tree / Graph') },
              { id: 'highlighter' as const, icon: Highlighter, label: pick('Đánh dấu', 'Highlighter') },
              { id: 'eraser' as const, icon: Eraser, label: pick('Tẩy', 'Eraser') }
            ].map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTool(item.id)}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          color: '#FFFFFF',
                          boxShadow: '0 4px 12px -4px var(--accent-glow)'
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-90 transition-all"
                  title={item.label}
                >
                  <Icon size={13} />
                </button>
              );
            })}
          </div>

          {/* Ink Color Swatches */}
          <div className="flex items-center gap-2 px-1">
            {PEN_COLORS.map((c) => {
              const active = color === c.value && tool !== 'eraser';
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setColor(c.value);
                    if (tool === 'eraser') setTool('pen');
                  }}
                  title={c.label}
                  style={{
                    backgroundColor: c.value === 'auto' ? 'var(--text-primary)' : c.value,
                    boxShadow: active
                      ? '0 0 0 2px var(--bg-panel-alt), 0 0 0 3.75px var(--accent-primary)'
                      : undefined
                  }}
                  className="w-4 h-4 rounded-full transition-transform hover:scale-110 active:scale-95"
                />
              );
            })}
          </div>

          {/* Stroke Size + Undo/Redo/Clear */}
          <div className="flex items-center gap-1.5">
            <div
              style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))' }}
              className="flex items-center gap-0.5 p-0.5 rounded-full"
            >
              {SIZES.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSize(s)}
                  style={{
                    backgroundColor:
                      size === s
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))'
                        : 'transparent'
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center transition-colors"
                  title={`${pick('Cỡ nét', 'Stroke')} ${s}px`}
                >
                  <span
                    style={{
                      width: `${s + 3}px`,
                      height: `${s + 3}px`,
                      backgroundColor: size === s ? 'var(--accent-primary)' : 'var(--text-secondary)'
                    }}
                    className="rounded-full"
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={strokes.length === 0}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                  color: 'var(--text-secondary)'
                }}
                className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] active:scale-90 disabled:opacity-30 flex items-center justify-center transition-all"
                title={pick('Hoàn tác', 'Undo')}
              >
                <Undo2 size={12.5} />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                  color: 'var(--text-secondary)'
                }}
                className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] active:scale-90 disabled:opacity-30 flex items-center justify-center transition-all"
                title={pick('Làm lại', 'Redo')}
              >
                <Redo2 size={12.5} />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (strokes.length > 0) {
                    setStrokes([]);
                    setRedoStack([]);
                  }
                }}
                disabled={strokes.length === 0}
                style={{ backgroundColor: 'rgba(244, 63, 94, 0.12)' }}
                className="w-7 h-7 rounded-full hover:bg-rose-500/20 text-rose-400 active:scale-90 disabled:opacity-30 flex items-center justify-center transition-all"
                title={pick('Xóa toàn bộ bảng nháp', 'Clear scratchpad')}
              >
                <Trash2 size={12.5} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Recessed Borderless Craft Drawing Sheet */}
      <div
        ref={containerRef}
        style={{
          ...paperBgStyle,
          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 75%, var(--bg-panel))'
        }}
        className="flex-1 min-h-0 mx-3 mb-3 rounded-[22px] relative overflow-hidden cursor-crosshair"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="block w-full h-full touch-none"
        />

        {pkPreviewUrl ? (
          <div
            style={{ backgroundColor: 'var(--bg-panel)' }}
            className="absolute inset-0 flex flex-col items-center justify-center p-4 gap-3"
          >
            <img
              src={pkPreviewUrl}
              alt="Apple PencilKit Sketch"
              onClick={() => void handleOpenNativePencilKit()}
              className="max-w-full max-h-[78%] object-contain rounded-[18px] cursor-pointer shadow-lg"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOpenNativePencilKit()}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                  color: 'var(--accent-primary)'
                }}
                className="arena-sheen-card h-8 px-3.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
              >
                <PenTool size={11.5} />
                <span>{pick('Vẽ tiếp bằng PencilKit', 'Continue in PencilKit')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPkDrawingBase64(null);
                  setPkPreviewUrl(null);
                  try {
                    localStorage.removeItem(pencilKitStorageKeyFor(projectKey));
                  } catch {
                    // ignore
                  }
                }}
                style={{ backgroundColor: 'rgba(244, 63, 94, 0.12)', color: '#FB7185' }}
                className="h-8 px-3 rounded-full text-[11px] font-semibold hover:bg-rose-500/20 active:scale-95 transition-all"
              >
                {pick('Xóa', 'Clear')}
              </button>
            </div>
          </div>
        ) : strokes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <div
              style={{
                background:
                  'radial-gradient(48px circle at 30% 25%, color-mix(in srgb, var(--accent-primary) 24%, transparent), transparent 75%), var(--bg-panel-alt)',
                color: 'var(--accent-primary)'
              }}
              className="w-12 h-12 rounded-[16px] flex items-center justify-center mb-3 opacity-85"
            >
              <PenTool size={20} />
            </div>
            <p className="text-[12.5px] font-bold opacity-75">
              {pick('Vẽ cây, đồ thị, trace mảng bằng Apple Pencil', 'Sketch trees, graphs, or trace arrays with Apple Pencil')}
            </p>
            <p className="text-[11px] mt-1 opacity-55" style={{ color: 'var(--text-secondary)' }}>
              {pick('Tự động lưu theo dự án · Hỗ trợ nét lực nhấn & mũi tên', 'Auto-saved per project · Pressure sensitivity & arrows')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
