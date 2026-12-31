'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import {
  Loader2,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  BookOpen,
  Maximize2,
  Minimize2,
  Download,
  RefreshCw,
  RotateCcw,
  MoveVertical,
  MoveHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export type BookPaperTheme = 'cream' | 'sepia' | 'dark';
type FitMode = 'width' | 'page';

interface PdfViewProps {
  url: string;
  title?: string;
  author?: string;
  paperTheme?: BookPaperTheme;
  onThemeChange?: (theme: BookPaperTheme) => void;
  initialPage?: number;
  onPageChange?: (page: number, totalPages: number) => void;
}

export function PdfView({
  url,
  paperTheme: controlledTheme,
  onThemeChange,
  initialPage,
  onPageChange,
}: PdfViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  const [containerWidth, setContainerWidth] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const [pageAspectRatio, setPageAspectRatio] = useState(0.71); // width / height fallback (A4/book)
  const [isDesktop, setIsDesktop] = useState(false);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.0);
  const [fitMode, setFitMode] = useState<FitMode>('page');
  const [preferTwoPage, setPreferTwoPage] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [internalTheme, setInternalTheme] = useState<BookPaperTheme>('cream');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [restoredInitial, setRestoredInitial] = useState(false);

  const theme = controlledTheme ?? internalTheme;
  const setTheme = (t: BookPaperTheme) => {
    setInternalTheme(t);
    onThemeChange?.(t);
  };

  // Measure available reading width & height dynamically on every device & orientation change
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      setContainerWidth(el.clientWidth);
      setContainerHeight(el.clientHeight);
      const desktop = window.innerWidth >= 1024;
      setIsDesktop(desktop);
      if (!desktop) {
        setFitMode('width');
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [isFullscreen]);

  useEffect(() => {
    setPageNumber(initialPage && initialPage > 0 ? initialPage : 1);
    setPageInput(String(initialPage && initialPage > 0 ? initialPage : 1));
    setRestoredInitial(Boolean(initialPage && initialPage > 0));
    setIsLoading(true);
    setLoadError(null);
  }, [url]);

  useEffect(() => {
    if (initialPage && initialPage > 0 && !restoredInitial && numPages) {
      setPageNumber(Math.min(numPages, initialPage));
      setRestoredInitial(true);
    }
  }, [initialPage, restoredInitial, numPages]);

  useEffect(() => {
    setPageInput(String(pageNumber));
    if (numPages && numPages > 0) {
      onPageChange?.(pageNumber, numPages);
    }
    if (stageRef.current) {
      stageRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pageNumber, numPages]);

  const effectiveTwoPage = isDesktop && preferTwoPage && (numPages || 1) > 1;
  const step = effectiveTwoPage ? 2 : 1;

  const goPrev = () => setPageNumber((p) => Math.max(1, p - step));
  const goNext = () => {
    if (!numPages) return;
    setPageNumber((p) => {
      const next = p + step;
      return next <= numPages ? next : p;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function onDocumentLoadSuccess({ numPages: total }: { numPages: number }) {
    setNumPages(total);
    if (initialPage && initialPage > 0 && !restoredInitial) {
      setPageNumber(Math.min(total, initialPage));
      setRestoredInitial(true);
    }
    setIsLoading(false);
    setLoadError(null);
  }

  function onPageLoadSuccess(page: { originalWidth?: number; originalHeight?: number }) {
    if (page.originalWidth && page.originalHeight && page.originalHeight > 0) {
      const ratio = page.originalWidth / page.originalHeight;
      if (ratio > 0.4 && ratio < 1.8 && Math.abs(ratio - pageAspectRatio) > 0.02) {
        setPageAspectRatio(ratio);
      }
    }
  }

  function onDocumentLoadError(err: Error) {
    console.error('PDF load error:', err);
    setIsLoading(false);
    setLoadError(err.message || 'Unable to load this PDF book.');
  }

  const rightPageNumber =
    effectiveTwoPage && numPages && pageNumber + 1 <= numPages ? pageNumber + 1 : null;

  // Compute exact fit width using BOTH container width AND viewport height (in 'page' mode)
  const fallbackWidth = isDesktop ? (effectiveTwoPage ? 440 : 620) : 340;
  let widthBound = fallbackWidth;
  if (containerWidth > 0) {
    if (effectiveTwoPage) {
      // leave room for floating side arrows (88px total) + book padding
      widthBound = Math.min(680, Math.max(280, Math.floor((containerWidth - 116) / 2)));
    } else if (containerWidth < 640) {
      widthBound = Math.max(240, containerWidth - 14);
    } else if (containerWidth < 1024) {
      widthBound = Math.min(760, Math.max(320, containerWidth - 32));
    } else {
      widthBound = Math.min(900, Math.max(420, containerWidth - 120));
    }
  }

  let fitWidth = widthBound;
  if (isDesktop && fitMode === 'page' && containerHeight > 120) {
    const heightBound = Math.floor((containerHeight - 36) * pageAspectRatio);
    fitWidth = Math.max(260, Math.min(widthBound, heightBound));
  }
  const pageWidth = Math.round(fitWidth * scale);

  const progressPct =
    numPages && numPages > 0
      ? Math.min(100, Math.round(((rightPageNumber ?? pageNumber) / numPages) * 100))
      : 0;

  const isDark = theme === 'dark';

  const containerBg =
    theme === 'cream'
      ? 'bg-[#efe8d8] text-[#2b2118]'
      : theme === 'sepia'
        ? 'bg-[#e4d3b4] text-[#332314]'
        : 'bg-[#0f0b17] text-stone-100';

  const chromeBg =
    isDark
      ? 'bg-[#171124] border-white/10 text-stone-100'
      : theme === 'sepia'
        ? 'bg-[#efe1c6] border-amber-900/20 text-[#2b1d10]'
        : 'bg-[#f8f3e6] border-amber-900/15 text-[#2b2118]';

  // Paper-matched button classes so buttons are ALWAYS high-contrast (never black on cream/sepia!)
  const navBtnClass = isDark
    ? 'bg-white/10 hover:bg-white/20 text-stone-100 border border-white/15 disabled:opacity-35 disabled:hover:bg-white/10'
    : 'bg-black/5 hover:bg-black/10 text-[#2b2118] border border-amber-900/25 disabled:opacity-35 disabled:hover:bg-black/5';

  const iconBtnClass = isDark
    ? 'text-stone-200 hover:bg-white/10 hover:text-white'
    : 'text-[#2b2118] hover:bg-black/10 hover:text-[#1a120b]';

  // True eye-comfort paper tint filter on the PDF canvas itself
  const pageCanvasFilter = isDark
    ? 'invert-[0.88] hue-rotate-180 contrast-[0.95] brightness-[0.96]'
    : theme === 'sepia'
      ? 'sepia-[0.22] contrast-[0.98] brightness-[0.96]'
      : 'brightness-[0.985] sepia-[0.04]';

  const handleTouchStart = (e: React.TouchEvent) => {
    if (scale > 1.05) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (scale > 1.05 || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 60) {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col rounded-xl sm:rounded-2xl overflow-hidden border shadow-xl transition-colors duration-300',
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none h-[100dvh]'
          : 'h-[calc(100dvh-5.25rem)] sm:h-[calc(100dvh-5.5rem)] min-h-[480px]',
        containerBg,
        isDark ? 'border-white/10' : 'border-amber-900/20'
      )}
    >
      {/* Compact Single-Row Reader Toolbar */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 border-b shrink-0',
          chromeBg
        )}
      >
        {/* Left: Paper Theme + View Mode + Fit Mode */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className={cn(
              'flex items-center gap-1 rounded-lg p-0.5 border',
              isDark ? 'border-white/15' : 'border-amber-900/20'
            )}
          >
            {(
              [
                { id: 'cream', label: 'Cream', swatch: 'bg-[#faf4e6]' },
                { id: 'sepia', label: 'Sepia', swatch: 'bg-[#e8d2ac]' },
                { id: 'dark', label: 'Night', swatch: 'bg-[#181223]' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                title={`${opt.label} paper`}
                aria-label={`${opt.label} paper`}
                className={cn(
                  'w-5 h-5 sm:w-6 sm:h-6 rounded border transition-transform',
                  opt.swatch,
                  theme === opt.id
                    ? 'ring-2 ring-amber-500 scale-105 border-amber-500'
                    : 'border-black/25 opacity-80 hover:opacity-100'
                )}
              />
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPreferTwoPage((v) => !v)}
            className={cn('hidden lg:inline-flex gap-1.5 h-8 px-2.5 text-xs', iconBtnClass)}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {preferTwoPage ? '2-Page' : '1-Page'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setScale(1.0);
              setFitMode((m) => (m === 'page' ? 'width' : 'page'));
            }}
            className={cn('hidden lg:inline-flex gap-1.5 h-8 px-2.5 text-xs', iconBtnClass)}
            title={fitMode === 'page' ? 'Switch to Fit Width' : 'Switch to Fit Full Page'}
          >
            {fitMode === 'page' ? (
              <>
                <MoveHorizontal className="w-3.5 h-3.5" />
                Fit Page
              </>
            ) : (
              <>
                <MoveVertical className="w-3.5 h-3.5" />
                Fit Width
              </>
            )}
          </Button>
        </div>

        {/* Right: Zoom + Reset + Download + Fullscreen */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <Button
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8', iconBtnClass)}
            onClick={() => setScale((s) => Math.max(0.7, Number((s - 0.1).toFixed(2))))}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-4 h-4" />
          </Button>
          <span className="text-[11px] sm:text-xs font-mono w-10 text-center tabular-nums">
            {Math.round(scale * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8', iconBtnClass)}
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.1).toFixed(2))))}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </Button>

          {scale !== 1.0 && (
            <Button
              variant="ghost"
              size="icon"
              className={cn('h-8 w-8', iconBtnClass)}
              onClick={() => setScale(1.0)}
              title="Reset zoom"
              aria-label="Reset zoom"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8', iconBtnClass)}
            asChild
            title="Download PDF"
          >
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Download PDF">
              <Download className="w-4 h-4" />
            </a>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className={cn('h-8 w-8', iconBtnClass)}
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen reading'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen reading'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {/* Slim Reading Progress Bar */}
      <div className={cn('h-[2px] w-full shrink-0', isDark ? 'bg-white/10' : 'bg-amber-900/10')}>
        <div
          className="h-full bg-amber-500 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Viewport-Locked Open-Book Stage with Side Turn Arrows */}
      <div className="relative flex-1 min-h-0 flex items-stretch">
        {/* Desktop Floating Left Page-Turn Arrow */}
        <button
          type="button"
          onClick={goPrev}
          disabled={pageNumber <= 1}
          aria-label="Previous page"
          className={cn(
            'hidden md:flex items-center justify-center w-11 shrink-0 transition-colors disabled:opacity-20 disabled:cursor-not-allowed z-10',
            isDark
              ? 'text-stone-300 hover:bg-white/5 hover:text-white'
              : 'text-[#5b4630] hover:bg-black/5 hover:text-[#2b1d10]'
          )}
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        {/* Scrollable Stage (scrolls only when zoomed or in Fit Width mode) */}
        <div
          ref={stageRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex-1 min-w-0 overflow-auto flex items-start justify-center p-2 sm:p-3 relative"
        >
          {isLoading && !loadError && (
            <div className="absolute inset-0 flex items-center justify-center z-20 bg-inherit/85 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-3">
                <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
                <p className="text-sm font-serif opacity-80">Opening book pages...</p>
              </div>
            </div>
          )}

          {loadError ? (
            <div className="max-w-md my-auto text-center p-6 sm:p-8 rounded-2xl border border-current/15 bg-black/5 space-y-4">
              <p className="font-serif text-lg font-semibold">Could not render PDF inline</p>
              <p className="text-xs opacity-75 break-words">{loadError}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsLoading(true);
                    setLoadError(null);
                    setReloadNonce((n) => n + 1);
                  }}
                >
                  <RefreshCw className="w-4 h-4 mr-2" /> Retry
                </Button>
                <Button size="sm" asChild>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    Open PDF Directly
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                'relative rounded-lg sm:rounded-xl p-1 sm:p-1.5 my-auto transition-all',
                isDark
                  ? 'bg-[#1b1526] shadow-[0_18px_50px_rgba(0,0,0,0.75)] ring-1 ring-white/10'
                  : 'bg-[#7c5836]/20 shadow-[0_18px_50px_rgba(45,28,12,0.3)] ring-1 ring-amber-950/20'
              )}
            >
              <Document
                key={`${url}-${reloadNonce}`}
                file={url}
                onLoadSuccess={onDocumentLoadSuccess}
                onLoadError={onDocumentLoadError}
                loading={null}
                className="flex flex-row items-stretch justify-center gap-0"
              >
                {/* Left / Single Book Page */}
                <div
                  className={cn(
                    'relative overflow-hidden bg-white',
                    rightPageNumber ? 'rounded-l-md border-r border-black/15' : 'rounded-md'
                  )}
                >
                  {rightPageNumber && (
                    <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-black/12 to-transparent z-10" />
                  )}
                  <div className={cn(pageCanvasFilter, 'transition-[filter] duration-300')}>
                    <Page
                      pageNumber={pageNumber}
                      width={pageWidth}
                      onLoadSuccess={onPageLoadSuccess}
                      renderTextLayer={true}
                      renderAnnotationLayer={true}
                    />
                  </div>
                </div>

                {/* Right Book Page (Desktop >=1024px 2-page spread) */}
                {rightPageNumber && (
                  <div className="relative overflow-hidden bg-white rounded-r-md">
                    <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-black/12 to-transparent z-10" />
                    <div className={cn(pageCanvasFilter, 'transition-[filter] duration-300')}>
                      <Page
                        pageNumber={rightPageNumber}
                        width={pageWidth}
                        renderTextLayer={true}
                        renderAnnotationLayer={true}
                      />
                    </div>
                  </div>
                )}
              </Document>
            </div>
          )}
        </div>

        {/* Desktop Floating Right Page-Turn Arrow */}
        <button
          type="button"
          onClick={goNext}
          disabled={!numPages || pageNumber + (rightPageNumber ? 1 : 0) >= numPages}
          aria-label="Next page"
          className={cn(
            'hidden md:flex items-center justify-center w-11 shrink-0 transition-colors disabled:opacity-20 disabled:cursor-not-allowed z-10',
            isDark
              ? 'text-stone-300 hover:bg-white/5 hover:text-white'
              : 'text-[#5b4630] hover:bg-black/5 hover:text-[#2b1d10]'
          )}
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Always-Visible Paper-Matched Bottom Page Controls */}
      <div
        className={cn(
          'px-2.5 sm:px-4 py-2 border-t flex items-center justify-between gap-2 shrink-0 pb-safe',
          chromeBg
        )}
      >
        <button
          type="button"
          onClick={goPrev}
          disabled={pageNumber <= 1}
          className={cn(
            'inline-flex items-center justify-center rounded-lg h-9 px-2.5 sm:px-4 text-xs sm:text-sm font-medium transition-colors',
            navBtnClass
          )}
        >
          <ChevronLeft className="w-4 h-4 sm:mr-1" />
          <span className="hidden sm:inline">Previous</span>
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = parseInt(pageInput, 10);
            if (Number.isFinite(parsed) && numPages) {
              setPageNumber(Math.min(numPages, Math.max(1, parsed)));
            }
          }}
          className="flex items-center gap-1.5 text-xs sm:text-sm font-serif"
        >
          <span className="hidden sm:inline opacity-80">Page</span>
          <input
            type="number"
            min={1}
            max={numPages || 1}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            aria-label="Go to page number"
            className={cn(
              'w-12 sm:w-14 h-8 text-center rounded-md border bg-transparent font-mono text-xs font-semibold tabular-nums',
              isDark ? 'border-white/25 text-stone-100' : 'border-amber-900/30 text-[#2b2118]'
            )}
          />
          <span className="opacity-80 whitespace-nowrap tabular-nums">
            {rightPageNumber ? `– ${rightPageNumber}` : ''} of {numPages || '--'}
          </span>
          <span className="hidden md:inline-block ml-1 text-[11px] font-mono opacity-60">
            ({progressPct}%)
          </span>
        </form>

        <button
          type="button"
          onClick={goNext}
          disabled={!numPages || pageNumber + (rightPageNumber ? 1 : 0) >= numPages}
          className={cn(
            'inline-flex items-center justify-center rounded-lg h-9 px-2.5 sm:px-4 text-xs sm:text-sm font-medium transition-colors',
            navBtnClass
          )}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-4 h-4 sm:ml-1" />
        </button>
      </div>
    </div>
  );
}
