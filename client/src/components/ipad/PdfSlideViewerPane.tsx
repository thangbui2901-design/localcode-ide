import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Download,
  X,
  FolderOpen,
  Upload,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  HardDrive,
  Info,
  PictureInPicture2,
  MoreHorizontal,
  Moon,
  Sun,
  Sunset,
  PanelTop,
  FileText,
  Blend,
  Eye
} from 'lucide-react';
import { GoogleDriveLogo } from '../GoogleDriveLogo';
import { formatDriveBytes } from '../../services/googleDriveSync';
import { getSavedPdfPage, savePdfPage } from '../../utils/pdfCacheVault';
import { hapticLight, hapticSelection } from '../../utils/iosNative';
import {
  isNativeIpadBridgeAvailable,
  openBlobInNativeQuickLook,
  openNativePdfViewer
} from '../../utils/nativeIpadBridge';
import { useI18n } from '../../utils/i18n';

export interface ActivePdfDocument {
  id?: string;
  name: string;
  blobUrl: string;
  size?: number;
  fromCache?: boolean;
}

interface PdfSlideViewerPaneProps {
  pdfDoc: ActivePdfDocument | null;
  onOpenDrivePicker: () => void;
  onOpenLocalPdf: (file: File) => void;
  onClose: () => void;
  onPopOutPip?: () => void;
  isPip?: boolean;
  isSheet?: boolean;
  pipOpacity?: number;
  onPipOpacityChange?: (nextPercent: number) => void;
}

type PdfReadingTheme = 'light' | 'sepia' | 'dark';

const PDF_THEME_STORAGE_KEY = 'codeide_pdf_reading_theme_v1';
const LEGACY_DARK_PDF_STORAGE_KEY = 'codeide_pdf_dark_reading_v1';
const TOOLBAR_PDF_STORAGE_KEY = 'codeide_pdf_native_toolbar_v1';
const HAIRLINE_COLOR = 'color-mix(in srgb, var(--text-primary) 7%, transparent)';

function readReadingTheme(): PdfReadingTheme {
  try {
    const raw = window.localStorage.getItem(PDF_THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'sepia' || raw === 'dark') return raw;
    if (window.localStorage.getItem(LEGACY_DARK_PDF_STORAGE_KEY) === '1') return 'dark';
    return 'light';
  } catch {
    return 'light';
  }
}

function writeReadingTheme(theme: PdfReadingTheme): void {
  try {
    window.localStorage.setItem(PDF_THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function detectIosLike(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function writeBoolPref(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // Ignore storage quota / private mode errors
  }
}

const MiniSwitch: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    style={{
      backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)'
    }}
    className="w-[36px] h-[20px] rounded-full p-[2px] flex items-center transition-colors duration-200 shrink-0"
  >
    <span
      className={`w-[16px] h-[16px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-[16px]' : 'translate-x-0'
      }`}
    />
  </span>
);

function useSpringMorphPopover(open: boolean, initialHeight: number) {
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);
  const [contentHeight, setContentHeight] = useState(initialHeight);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const triggerPulse = () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      setMorphPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setMorphPulse(false), 400);
    };

    if (open) {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      setMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 40) {
          setContentHeight(innerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (mounted) {
      triggerPulse();
      setExpanded(false);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        setMounted(false);
      }, 340);
    }

    return () => {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (el.scrollHeight > 40) setContentHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  return { mounted, expanded, morphPulse, contentHeight, innerRef };
}

/**
 * Borderless Bento PDF Slide & Document Reader matching GoogleDrivePanel & FloatingPipWindow.
 * Uses native Chromium PDF Viewer / Apple iPadOS PDFKit via authenticated Blob URL (0 KB extra bundle).
 * Supports 1-tap return to Google Drive, Stage Manager PiP pop-out, saved page bookmark,
 * optional dark reading mode, drag-and-drop local PDFs, and offline cache indicator.
 */
export const PdfSlideViewerPane: React.FC<PdfSlideViewerPaneProps> = ({
  pdfDoc,
  onOpenDrivePicker,
  onOpenLocalPdf,
  onClose,
  onPopOutPip,
  isPip = false,
  isSheet = false,
  pipOpacity = 100,
  onPipOpacityChange
}) => {
  const { pick } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRootRef = useRef<HTMLDivElement | null>(null);
  const isIosLike = useMemo(() => detectIosLike(), []);
  const [iosTipDismissed, setIosTipDismissed] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [activePopover, setActivePopover] = useState<'page' | 'more' | null>(null);
  const [readingTheme, setReadingTheme] = useState<PdfReadingTheme>(() => readReadingTheme());
  const [showNativeToolbar, setShowNativeToolbar] = useState<boolean>(() =>
    readBoolPref(TOOLBAR_PDF_STORAGE_KEY, true)
  );
  const [forceToolbarInDark, setForceToolbarInDark] = useState(false);
  const pagePopover = useSpringMorphPopover(activePopover === 'page' && Boolean(pdfDoc), 92);
  const morePopover = useSpringMorphPopover(activePopover === 'more', pdfDoc ? (isPip ? 318 : 256) : 56);

  const docKey = pdfDoc ? pdfDoc.id || `local:${pdfDoc.name}` : undefined;
  const [pageNum, setPageNum] = useState<number>(() => getSavedPdfPage(docKey));
  const [pageDraft, setPageDraft] = useState<string>(() => String(getSavedPdfPage(docKey)));
  const [iframeRevision, setIframeRevision] = useState(0);

  useEffect(() => {
    const saved = getSavedPdfPage(docKey);
    setPageNum(saved);
    setPageDraft(String(saved));
    setIframeRevision((r) => r + 1);
    setActivePopover(null);
  }, [docKey, pdfDoc?.blobUrl]);

  // Dismiss open popover on outside click, Escape, or focus entering the PDF iframe
  useEffect(() => {
    if (!activePopover) return;
    const onPointerDown = (e: PointerEvent) => {
      if (popoverRootRef.current && !popoverRootRef.current.contains(e.target as Node)) {
        setActivePopover(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePopover(null);
    };
    const onWindowBlur = () => setActivePopover(null);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [activePopover]);

  const jumpToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(9999, Math.floor(next || 1)));
    setPageNum(clamped);
    setPageDraft(String(clamped));
    savePdfPage(docKey, clamped);
    setIframeRevision((r) => r + 1);
  };

  const toolbarVisible = readingTheme === 'dark' ? forceToolbarInDark : showNativeToolbar;

  const cycleReadingTheme = () => {
    hapticSelection();
    const prev = readingTheme;
    const next: PdfReadingTheme = prev === 'light' ? 'sepia' : prev === 'sepia' ? 'dark' : 'light';
    writeReadingTheme(next);
    setReadingTheme(next);
    const prevToolbar = prev === 'dark' ? forceToolbarInDark : showNativeToolbar;
    const nextToolbar = next === 'dark' ? false : showNativeToolbar;
    if (next === 'dark' && forceToolbarInDark) setForceToolbarInDark(false);
    if (prevToolbar !== nextToolbar) {
      setIframeRevision((r) => r + 1);
    }
  };

  const toggleNativeToolbar = () => {
    hapticSelection();
    if (readingTheme === 'dark') {
      setForceToolbarInDark((prev) => !prev);
      setIframeRevision((r) => r + 1);
      return;
    }
    setShowNativeToolbar((prev) => {
      const next = !prev;
      writeBoolPref(TOOLBAR_PDF_STORAGE_KEY, next);
      setIframeRevision((r) => r + 1);
      return next;
    });
  };

  const effectiveToolbar = toolbarVisible ? 1 : 0;

  const viewerSrc = useMemo(() => {
    if (!pdfDoc) return '';
    return `${pdfDoc.blobUrl}#page=${pageNum}&view=FitH&toolbar=${effectiveToolbar}`;
  }, [pdfDoc, pageNum, effectiveToolbar]);

  const externalViewerSrc = useMemo(() => {
    if (!pdfDoc) return '';
    return `${pdfDoc.blobUrl}#page=${pageNum}&view=FitH`;
  }, [pdfDoc, pageNum]);

  const displayTitle = useMemo(() => {
    if (!pdfDoc) return pick('Slide PDF', 'PDF Slides');
    return pdfDoc.name.replace(/\.pdf$/i, '') || pdfDoc.name;
  }, [pdfDoc, pick]);

  const sizeLabel = pdfDoc?.size !== undefined ? formatDriveBytes(pdfDoc.size) : '';

  const handleDownload = () => {
    if (!pdfDoc) return;
    const a = document.createElement('a');
    a.href = pdfDoc.blobUrl;
    a.download = pdfDoc.name || 'slide.pdf';
    a.click();
    setActivePopover(null);
  };

  const handleOpenNativeQuickLook = async () => {
    if (!pdfDoc || !isNativeIpadBridgeAvailable()) return;
    setActivePopover(null);
    try {
      const res = await fetch(pdfDoc.blobUrl);
      const blob = await res.blob();
      await openBlobInNativeQuickLook(pdfDoc.name || 'slide.pdf', blob);
    } catch {
      // Ignore if blob is unavailable
    }
  };

  const handleOpenNativePdfKit = async (): Promise<boolean> => {
    if (!pdfDoc || !isNativeIpadBridgeAvailable()) return false;
    setActivePopover(null);
    try {
      const res = await fetch(pdfDoc.blobUrl);
      const blob = await res.blob();
      const pdfBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error || new Error('Failed to read PDF blob'));
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsDataURL(blob);
      });
      const result = await openNativePdfViewer({
        title: pdfDoc.name,
        pdfBase64,
        initialPage: pageNum,
        readingTheme,
        isDarkUi: document.documentElement.classList.contains('dark')
      });
      if (!result) return false;
      if (result.lastPage && result.lastPage > 0) {
        setPageNum(result.lastPage);
        setPageDraft(String(result.lastPage));
        savePdfPage(docKey, result.lastPage);
      }
      if (
        result.readingTheme === 'light' ||
        result.readingTheme === 'sepia' ||
        result.readingTheme === 'dark'
      ) {
        writeReadingTheme(result.readingTheme);
        setReadingTheme(result.readingTheme);
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleOpenExternal = () => {
    if (!pdfDoc) return;
    if (isNativeIpadBridgeAvailable()) {
      void handleOpenNativePdfKit().then((opened) => {
        if (!opened) {
          window.open(externalViewerSrc || pdfDoc.blobUrl, '_blank', 'noopener,noreferrer');
        }
      });
      return;
    }
    window.open(externalViewerSrc || pdfDoc.blobUrl, '_blank', 'noopener,noreferrer');
    setActivePopover(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const dropped = Array.from(e.dataTransfer.files || []).find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (dropped) {
      onOpenLocalPdf(dropped);
    }
  };

  const buildMorphShellStyle = (
    expanded: boolean,
    morphPulse: boolean,
    expandedW: number,
    expandedH: number,
    collapsedW: number,
    expandedRadius: string
  ): React.CSSProperties => ({
    position: 'absolute',
    right: '0px',
    top: expanded ? '36px' : '0px',
    width: expanded ? `${expandedW}px` : `${collapsedW}px`,
    height: expanded ? `${expandedH}px` : '28px',
    borderRadius: expanded ? expandedRadius : '14px',
    opacity: expanded ? 1 : 0,
    pointerEvents: expanded ? 'auto' : 'none',
    background:
      'radial-gradient(240px circle at 86% 0%, color-mix(in srgb, var(--accent-primary) 20%, transparent), transparent 72%), radial-gradient(180px circle at 10% 100%, color-mix(in srgb, var(--accent-secondary) 12%, transparent), transparent 70%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
    backdropFilter: 'blur(36px) saturate(195%)',
    WebkitBackdropFilter: 'blur(36px) saturate(195%)',
    border: morphPulse
      ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
      : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
    boxShadow: morphPulse
      ? '0 26px 68px -12px rgba(0, 0, 0, 0.74), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
      : '0 26px 66px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
    color: 'var(--text-primary)',
    overflow: 'hidden',
    transition: expanded
      ? [
          'top 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
          'width 0.42s cubic-bezier(0.32, 1.16, 0.38, 1)',
          'height 0.42s cubic-bezier(0.32, 1.12, 0.38, 1)',
          'border-radius 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
          'opacity 0.18s ease',
          'box-shadow 0.32s ease',
          'border-color 0.32s ease'
        ].join(', ')
      : [
          'top 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
          'width 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
          'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
          'border-radius 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
          'opacity 0.18s ease 0.1s',
          'box-shadow 0.24s ease',
          'border-color 0.24s ease'
        ].join(', ')
  });

  const buildMorphInnerStyle = (expanded: boolean, expandedW: number): React.CSSProperties => ({
    width: `${expandedW}px`,
    opacity: expanded ? 1 : 0,
    transform: expanded ? 'scale(1) translate3d(0, 0, 0)' : 'scale(0.88) translate3d(0, -10px, 0)',
    filter: expanded ? 'blur(0px)' : 'blur(6px)',
    transformOrigin: 'top right',
    transition: expanded
      ? 'opacity 0.24s ease 0.06s, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.24s ease 0.05s'
      : 'opacity 0.14s ease, transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
  });

  const renderPageStepper = (compact: boolean) => (
    <div
      style={{ backgroundColor: compact ? 'var(--bg-panel-alt)' : 'var(--bg-panel)' }}
      className={`${compact ? 'h-7 px-1' : 'h-8 px-1.5'} rounded-full inline-flex items-center gap-0.5 shrink-0`}
    >
      <button
        type="button"
        onClick={() => jumpToPage(pageNum - 1)}
        disabled={pageNum <= 1}
        style={{ color: 'var(--text-secondary)' }}
        className={`${compact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-90 disabled:opacity-30 transition-all`}
        title={pick('Trang trước', 'Previous page')}
      >
        <ChevronLeft size={12} />
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          jumpToPage(parseInt(pageDraft, 10));
          setActivePopover(null);
        }}
        className="inline-flex items-center"
      >
        <input
          type="number"
          min={1}
          max={9999}
          value={pageDraft}
          onChange={(e) => setPageDraft(e.target.value)}
          onBlur={() => {
            const parsed = parseInt(pageDraft, 10);
            if (Number.isFinite(parsed) && parsed !== pageNum) {
              jumpToPage(parsed);
            } else {
              setPageDraft(String(pageNum));
            }
          }}
          style={{
            backgroundColor: compact ? 'var(--bg-panel)' : 'var(--bg-panel-alt)',
            color: 'var(--text-primary)'
          }}
          className={`${compact ? 'w-9 h-5 text-[10.5px]' : 'w-12 h-6 text-[11.5px]'} rounded-full text-center font-mono font-bold outline-none select-text [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none`}
          aria-label={pick('Số trang PDF', 'PDF page number')}
        />
      </form>
      <button
        type="button"
        onClick={() => jumpToPage(pageNum + 1)}
        style={{ color: 'var(--text-secondary)' }}
        className={`${compact ? 'w-5 h-5' : 'w-6 h-6'} rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-90 transition-all`}
        title={pick('Trang sau', 'Next page')}
      >
        <ChevronRight size={12} />
      </button>
    </div>
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={handleDrop}
      style={{
        background: isPip
          ? 'transparent'
          : 'radial-gradient(360px circle at 88% 2%, color-mix(in srgb, var(--accent-primary) 10%, transparent), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className={`h-full relative flex flex-col select-none overflow-hidden ${
        isSheet ? 'rounded-t-[28px]' : ''
      }`}
    >
      {/* Hidden local PDF input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onOpenLocalPdf(f);
          e.target.value = '';
        }}
      />

      {/* Mobile Sheet Grabber */}
      {isSheet && (
        <div className="pt-2 pb-0.5 flex justify-center shrink-0">
          <span
            style={{ backgroundColor: 'color-mix(in srgb, var(--text-primary) 20%, transparent)' }}
            className="w-9 h-1 rounded-full"
          />
        </div>
      )}

      {/* ==================== SINGLE-ROW BORDERLESS HEADER (OR COMPACT PIP BAR) ==================== */}
      <div
        className={`relative z-30 flex items-center justify-between gap-2 shrink-0 ${
          isPip ? 'px-3 pt-2 pb-1.5' : isSheet ? 'px-3.5 pt-2 pb-2' : 'px-3.5 pt-3 pb-2'
        }`}
      >
        {/* Left: Clear Back-to-Drive Navigation Pill + Title / Metadata */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              hapticSelection();
              setActivePopover(null);
              onOpenDrivePicker();
            }}
            style={{
              backgroundColor: 'var(--bg-panel-alt)',
              color: 'var(--text-primary)'
            }}
            className="h-7 pl-1.5 pr-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
            title={pick('Quay lại Google Drive để mở tệp khác', 'Back to Google Drive to open another file')}
          >
            <ChevronLeft size={13} className="opacity-75 -mr-0.5 shrink-0" />
            <GoogleDriveLogo size={11.5} />
            <span>{isPip ? pick('Quay lại Drive', 'Drive') : 'Drive'}</span>
          </button>

          {!isPip ? (
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {!pdfDoc && (
                <BookOpen size={13.5} className="text-rose-400 shrink-0" />
              )}
              <span
                className="text-[13px] font-bold tracking-tight truncate"
                style={{ color: 'var(--text-primary)' }}
                title={
                  pdfDoc
                    ? `${pdfDoc.name}${sizeLabel ? ` · ${sizeLabel}` : ''}${
                        pdfDoc.fromCache ? ` · ${pick('Đã lưu offline', 'Cached offline')}` : ''
                      }`
                    : undefined
                }
              >
                {displayTitle}
              </span>
              {pdfDoc?.fromCache && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                  title={pick('Đã lưu đệm trên máy — mở offline', 'Cached offline')}
                />
              )}
            </div>
          ) : (
            pdfDoc && (
              <div className="flex items-center gap-1.5 min-w-0">
                {pdfDoc.fromCache && (
                  <span
                    style={{ backgroundColor: 'rgba(16, 185, 129, 0.16)', color: '#34D399' }}
                    className="h-6 px-2 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                    title={pick('Đã lưu đệm trên máy — mở tức thì không cần mạng', 'Cached offline')}
                  >
                    <HardDrive size={9.5} />
                    <span className="hidden sm:inline">Offline</span>
                  </span>
                )}
                {sizeLabel && (
                  <span
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                    className="h-6 px-2 rounded-full text-[10px] font-mono font-medium hidden sm:inline-flex items-center truncate"
                  >
                    {sizeLabel}
                  </span>
                )}
              </div>
            )
          )}
        </div>

        {/* Right: Minimal Circular Controls + 2-Way Elastic Spring Morph Popovers */}
        <div ref={popoverRootRef} className="relative flex items-center gap-1 shrink-0">
          {pdfDoc &&
            (isPip ? (
              renderPageStepper(true)
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setPageDraft(String(pageNum));
                    setActivePopover((v) => (v === 'page' ? null : 'page'));
                  }}
                  style={{
                    backgroundColor:
                      activePopover === 'page'
                        ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                        : 'var(--bg-panel-alt)',
                    color: activePopover === 'page' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    transform: pagePopover.morphPulse ? 'scale(0.92)' : 'scale(1)',
                    transition:
                      'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, color 0.2s ease'
                  }}
                  className="relative z-10 h-7 px-2 rounded-full text-[10.5px] font-mono font-bold inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95"
                  title={pick(`Trang ${pageNum} — bấm để nhảy trang (tự nhớ vị trí)`, `Page ${pageNum} — click to jump (auto-saved)`)}
                >
                  <Bookmark size={10.5} className={activePopover === 'page' ? '' : 'text-rose-400'} />
                  <span className="tabular-nums">{pageNum}</span>
                </button>

                {pagePopover.mounted && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={buildMorphShellStyle(
                      pagePopover.expanded,
                      pagePopover.morphPulse,
                      216,
                      Math.max(84, pagePopover.contentHeight),
                      44,
                      '22px'
                    )}
                    className="liquid-glass-surface absolute z-50"
                  >
                    <div
                      ref={pagePopover.innerRef}
                      style={buildMorphInnerStyle(pagePopover.expanded, 216)}
                      className="p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <span className="text-[11.5px] font-bold flex items-center gap-1.5">
                          <span
                            style={{ backgroundColor: 'rgba(244, 63, 94, 0.16)' }}
                            className="w-5 h-5 rounded-md text-rose-400 inline-flex items-center justify-center shrink-0"
                          >
                            <Bookmark size={10.5} />
                          </span>
                          <span>{pick('Đi tới trang', 'Jump to page')}</span>
                        </span>
                        <span
                          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                          className="h-[18px] px-1.5 rounded-full text-[9px] font-semibold leading-none inline-flex items-center"
                        >
                          {pick('Tự nhớ', 'Saved')}
                        </span>
                      </div>
                      <div
                        style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                        className="p-1.5 rounded-[14px] flex justify-center"
                      >
                        {renderPageStepper(false)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}

          {pdfDoc && isNativeIpadBridgeAvailable() && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                void handleOpenNativePdfKit();
              }}
              style={{
                backgroundColor:
                  'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                color: 'var(--accent-primary)'
              }}
              className="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
              title={pick('Mở bằng Apple PDFKit Native (120Hz · Tìm kiếm · Mục lục)', 'Open in Native Apple PDFKit Reader')}
            >
              <BookOpen size={11.5} />
              <span>PDFKit</span>
            </button>
          )}

          {pdfDoc && (
            <button
              type="button"
              onClick={cycleReadingTheme}
              style={{
                backgroundColor:
                  readingTheme === 'dark'
                    ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                    : readingTheme === 'sepia'
                      ? 'rgba(245, 158, 11, 0.18)'
                      : 'var(--bg-panel-alt)',
                color:
                  readingTheme === 'dark'
                    ? 'var(--accent-primary)'
                    : readingTheme === 'sepia'
                      ? '#FBBF24'
                      : 'var(--text-secondary)'
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all"
              title={
                readingTheme === 'light'
                  ? pick('Nền đọc: Sáng (bấm sang Giấy ấm)', 'Reading theme: Light (next: Warm Sepia)')
                  : readingTheme === 'sepia'
                    ? pick('Nền đọc: Giấy ấm (bấm sang Tối)', 'Reading theme: Warm Sepia (next: Dark)')
                    : pick('Nền đọc: Tối (bấm sang Sáng)', 'Reading theme: Dark (next: Light)')
              }
            >
              {readingTheme === 'dark' ? (
                <Moon size={12.5} />
              ) : readingTheme === 'sepia' ? (
                <Sunset size={12.5} />
              ) : (
                <Sun size={12.5} />
              )}
            </button>
          )}

          {!isPip && onPopOutPip && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setActivePopover(null);
                onPopOutPip();
              }}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all"
              title={pick('Tách thành cửa sổ nổi (PiP)', 'Pop out as floating window (PiP)')}
            >
              <PictureInPicture2 size={12.5} />
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setActivePopover((v) => (v === 'more' ? null : 'more'));
              }}
              style={{
                backgroundColor:
                  activePopover === 'more'
                    ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                    : 'var(--bg-panel-alt)',
                color: activePopover === 'more' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                transform: morePopover.morphPulse ? 'scale(0.88)' : 'scale(1)',
                transition:
                  'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, color 0.2s ease'
              }}
              className="relative z-10 w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90"
              title={pick('Tùy chọn PDF', 'PDF options')}
            >
              <MoreHorizontal size={13} />
            </button>

            {morePopover.mounted && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={buildMorphShellStyle(
                  morePopover.expanded,
                  morePopover.morphPulse,
                  252,
                  Math.max(54, morePopover.contentHeight),
                  28,
                  '24px'
                )}
                className="liquid-glass-surface absolute z-50"
              >
                <div
                  ref={morePopover.innerRef}
                  style={buildMorphInnerStyle(morePopover.expanded, 252)}
                  className="p-2 space-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setActivePopover(null);
                      fileInputRef.current?.click();
                    }}
                    className="w-full px-2.5 py-2 rounded-[13px] text-[12.5px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                  >
                    <span
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                        color: 'var(--accent-primary)'
                      }}
                      className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                    >
                      <Upload size={13.5} />
                    </span>
                    <span className="truncate">{pick('Mở tệp PDF từ máy', 'Open local PDF')}</span>
                  </button>

                  {pdfDoc && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          handleDownload();
                        }}
                        className="w-full px-2.5 py-2 rounded-[13px] text-[12.5px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                      >
                        <span
                          style={{
                            backgroundColor: 'rgba(16, 185, 129, 0.16)',
                            color: '#34D399'
                          }}
                          className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                        >
                          <Download size={13.5} />
                        </span>
                        <span className="truncate">{pick('Tải PDF về máy', 'Download PDF')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          handleOpenExternal();
                        }}
                        className="w-full px-2.5 py-2 rounded-[13px] text-[12.5px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                      >
                        <span
                          style={{
                            backgroundColor: 'rgba(56, 189, 248, 0.16)',
                            color: '#38BDF8'
                          }}
                          className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                        >
                          <ExternalLink size={13.5} />
                        </span>
                        <span className="truncate">{pick('Mở tab mới / PDFKit', 'Open in new tab')}</span>
                      </button>

                      {isNativeIpadBridgeAvailable() && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            void handleOpenNativeQuickLook();
                          }}
                          className="w-full px-2.5 py-2 rounded-[13px] text-[12.5px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                        >
                          <span
                            style={{
                              backgroundColor: 'rgba(139, 92, 246, 0.16)',
                              color: '#A78BFA'
                            }}
                            className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                          >
                            <Eye size={13.5} />
                          </span>
                          <span className="truncate">{pick('QuickLook & Chú thích', 'QuickLook & Markup')}</span>
                        </button>
                      )}

                      <div className="my-1.5 mx-2 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />

                      <button
                        type="button"
                        onClick={toggleNativeToolbar}
                        className="w-full px-2.5 py-2 rounded-[13px] text-[12.5px] font-semibold flex items-center justify-between gap-2 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                      >
                        <span className="inline-flex items-center gap-2.5 min-w-0">
                          <span
                            style={{
                              backgroundColor: toolbarVisible
                                ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                                : 'var(--bg-panel-alt)',
                              color: toolbarVisible ? 'var(--accent-primary)' : 'var(--text-secondary)'
                            }}
                            className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0 transition-colors"
                          >
                            <PanelTop size={13.5} />
                          </span>
                          <span className="truncate">{pick('Thanh công cụ PDF', 'PDF toolbar')}</span>
                        </span>
                        <MiniSwitch checked={toolbarVisible} />
                      </button>

                      {isPip && onPipOpacityChange && (
                        <div className="px-2.5 py-2 rounded-[13px] space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 text-[12px] font-semibold">
                              <span
                                style={{
                                  backgroundColor:
                                    pipOpacity < 100
                                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                                      : 'var(--bg-panel-alt)',
                                  color: pipOpacity < 100 ? 'var(--accent-primary)' : 'var(--text-secondary)'
                                }}
                                className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                              >
                                <Blend size={13.5} />
                              </span>
                              <span>{pick('Độ đậm cửa sổ', 'Opacity')}</span>
                            </span>
                            <span
                              className="text-[11px] font-mono font-bold tabular-nums opacity-75"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {pipOpacity}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={55}
                            max={100}
                            step={5}
                            value={pipOpacity}
                            onChange={(e) => onPipOpacityChange(Number(e.target.value))}
                            style={{ accentColor: 'var(--accent-primary)' }}
                            className="w-full h-1.5 rounded-full cursor-pointer"
                            aria-label={pick('Độ đậm cửa sổ PDF nổi', 'Floating PDF window opacity')}
                          />
                        </div>
                      )}

                      <div
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          boxShadow: 'inset 0 1px 0 color-mix(in srgb, var(--text-primary) 5%, transparent)'
                        }}
                        className="mt-1.5 px-2.5 py-2 rounded-[14px] flex items-center gap-2.5 min-w-0"
                      >
                        <span
                          style={{ backgroundColor: 'rgba(244, 63, 94, 0.16)' }}
                          className="w-7 h-7 rounded-[9px] text-rose-400 flex items-center justify-center shrink-0"
                        >
                          <FileText size={13} />
                        </span>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div
                            className="text-[11.5px] font-semibold truncate"
                            style={{ color: 'var(--text-primary)' }}
                            title={pdfDoc.name}
                          >
                            {pdfDoc.name}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] font-mono">
                            {sizeLabel && (
                              <span style={{ color: 'var(--text-secondary)' }} className="opacity-75">
                                {sizeLabel}
                              </span>
                            )}
                            {pdfDoc.fromCache && (
                              <span
                                style={{ backgroundColor: 'rgba(16, 185, 129, 0.16)', color: '#34D399' }}
                                className="px-1.5 py-px rounded-full text-[9px] font-sans font-bold leading-tight"
                              >
                                Offline
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {!isPip && (
            <button
              type="button"
              onClick={() => {
                setActivePopover(null);
                onClose();
              }}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all"
              title={pick('Đóng ngăn đọc PDF', 'Close PDF reader')}
            >
              <X size={13.5} />
            </button>
          )}
        </div>
      </div>

      {/* iPadOS / iOS Safari inline PDF scroll helper */}
      {pdfDoc && isIosLike && !iosTipDismissed && (
        <div className={`${isPip ? 'px-3' : 'px-3.5'} pb-2 shrink-0`}>
          <div
            style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#FCD34D' }}
            className="px-2.5 py-1.5 rounded-2xl text-[10.5px] flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Info size={12} className="shrink-0" />
              <span className="truncate">
                {pick(
                  'Safari chỉ hiện 1 trang trong khung? Mở PDFKit.',
                  'Safari limits inline scroll? Open PDFKit.'
                )}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleOpenExternal}
                className="h-5 px-2 rounded-full bg-amber-400/20 text-amber-200 font-bold text-[10px]"
              >
                PDFKit
              </button>
              <button
                type="button"
                onClick={() => setIosTipDismissed(true)}
                className="w-5 h-5 rounded-full flex items-center justify-center opacity-75 hover:opacity-100"
              >
                <X size={10.5} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== BODY ==================== */}
      <div className={`flex-1 min-h-0 flex flex-col overflow-hidden ${isPip ? 'px-2.5 pb-2.5' : 'px-3.5 pb-3.5'}`}>
        {pdfDoc ? (
          <div
            style={{
              backgroundColor:
                readingTheme === 'dark' ? '#1a1b1e' : readingTheme === 'sepia' ? '#242019' : 'var(--bg-canvas)',
              clipPath: 'inset(0 round 18px)',
              isolation: 'isolate',
              boxShadow: '0 14px 36px -18px rgba(0, 0, 0, 0.55)',
              WebkitOverflowScrolling: isIosLike ? 'touch' : undefined
            }}
            className={`flex-1 min-h-0 rounded-[18px] relative ${isIosLike ? 'overflow-auto' : 'overflow-hidden'}`}
          >
            <iframe
              key={`${pdfDoc.blobUrl}::${iframeRevision}`}
              src={viewerSrc}
              title={pdfDoc.name}
              style={{
                backgroundColor: '#1e1f22',
                filter:
                  readingTheme === 'dark'
                    ? 'invert(0.89) hue-rotate(180deg) contrast(0.95)'
                    : readingTheme === 'sepia'
                      ? 'sepia(0.32) brightness(0.96) contrast(0.96)'
                      : 'none',
                transition: 'filter 0.25s ease'
              }}
              className="w-full h-full border-0 block"
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col items-center justify-center px-2 py-4">
            <div className="max-w-[380px] w-full text-center space-y-5 arena-stage-enter">
              <div className="space-y-2.5">
                <div
                  style={{
                    background:
                      'radial-gradient(60px circle at 30% 20%, rgba(244, 63, 94, 0.26), transparent 72%), var(--bg-panel-alt)',
                    boxShadow: '0 14px 32px -14px rgba(0, 0, 0, 0.5)'
                  }}
                  className="hero-icon-float w-14 h-14 rounded-[20px] flex items-center justify-center mx-auto text-rose-400"
                >
                  <BookOpen size={24} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-[16px] font-bold tracking-[-0.02em]" style={{ color: 'var(--text-primary)' }}>
                    {pick('Đọc Slide PDF song song', 'Read PDF Slides Side-by-Side')}
                  </h3>
                  <p className="text-[11.5px] opacity-65 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {pick(
                      'Mở từ Google Drive hoặc kéo thả tệp PDF từ máy vào đây.',
                      'Open from Google Drive or drag & drop a local PDF here.'
                    )}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    onOpenDrivePicker();
                  }}
                  style={{
                    background:
                      'radial-gradient(140px circle at 14% 14%, color-mix(in srgb, var(--accent-primary) 20%, transparent), transparent 72%), var(--bg-panel-alt)',
                    boxShadow: '0 12px 28px -16px rgba(0, 0, 0, 0.45)'
                  }}
                  className="arena-sheen-card group rounded-[20px] p-3.5 text-left flex flex-col gap-3 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 overflow-hidden"
                >
                  <div
                    style={{ backgroundColor: 'var(--bg-panel)' }}
                    className="w-8 h-8 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-300"
                  >
                    <GoogleDriveLogo size={16} />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[12.5px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      Google Drive
                    </div>
                    <div className="text-[10.5px] opacity-65 truncate" style={{ color: 'var(--text-secondary)' }}>
                      {pick('PDF · Slides · Docs', 'PDF · Slides · Docs')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    fileInputRef.current?.click();
                  }}
                  style={{
                    background:
                      'radial-gradient(140px circle at 14% 14%, rgba(244, 63, 94, 0.18), transparent 72%), var(--bg-panel-alt)',
                    boxShadow: '0 12px 28px -16px rgba(0, 0, 0, 0.45)'
                  }}
                  className="arena-sheen-card group rounded-[20px] p-3.5 text-left flex flex-col gap-3 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-300 overflow-hidden"
                >
                  <div
                    style={{ backgroundColor: 'rgba(244, 63, 94, 0.16)' }}
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-rose-400 group-hover:scale-110 transition-transform duration-300"
                  >
                    <FolderOpen size={15.5} />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[12.5px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {pick('Tệp trên máy', 'Local file')}
                    </div>
                    <div className="text-[10.5px] opacity-65 truncate" style={{ color: 'var(--text-secondary)' }}>
                      {pick('Chọn hoặc kéo thả', 'Browse or drop')}
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Drag & Drop Overlay */}
      {isDragOver && (
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
            backdropFilter: 'blur(10px)',
            border: '2px dashed var(--accent-primary)'
          }}
          className="pointer-events-none absolute inset-3 rounded-[20px] flex flex-col items-center justify-center gap-2 z-40"
        >
          <FileText size={26} style={{ color: 'var(--accent-primary)' }} />
          <span className="text-[12.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
            {pick('Thả tệp PDF để đọc ngay', 'Drop PDF file to read')}
          </span>
        </div>
      )}
    </div>
  );
};
