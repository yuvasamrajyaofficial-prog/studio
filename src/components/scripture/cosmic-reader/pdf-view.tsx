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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

export type BookPaperTheme = 'cream' | 'sepia' | 'dark';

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
  const [isDesktop, setIsDesktop] = useState(false);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.0);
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

  // Measure available reading width dynamically on every device & orientation change
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      setContainerWidth(el.clientWidth);
      setIsDesktop(window.innerWidth >= 1024);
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

  function onDocumentLoadError(err: Error) {
    console.error('PDF load error:', err);
    setIsLoading(false);
    setLoadError(err.message || 'Unable to load this PDF book.');
  }

  const rightPageNumber =
    effectiveTwoPage && numPages && pageNumber + 1 <= numPages ? pageNumber + 1 : null;

  // Responsive auto-fit width calculation for phone, tablet, laptop & widescreen
  const fallbackWidth = isDesktop ? (effectiveTwoPage ? 520 : 760) : 340;
  let fitWidth = fallbackWidth;
  if (containerWidth > 0) {
    if (effectiveTwoPage) {
      const horizontalChrome = 48;
      fitWidth = Math.min(700, Math.max(320, Math.floor((containerWidth - horizontalChrome) / 2)));
    } else if (containerWidth < 640) {
      fitWidth = Math.max(240, containerWidth - 16);
    } else if (containerWidth < 1024) {
      fitWidth = Math.min(760, Math.max(320, containerWidth - 32));
    } else {
      fitWidth = Math.min(920, Math.max(420, containerWidth - 48));
    }
  }
  const pageWidth = Math.round(fitWidth * scale);

  const containerBg =
    theme === 'cream'
      ? 'bg-[#efe8d8] text-[#2b2118]'
      : theme === 'sepia'
        ? 'bg-[#e6d5b8] text-[#3a2818]'
        : 'bg-[#0f0b17] text-stone-100';

  const chromeBg =
    theme === 'dark'
      ? 'bg-[#171124]/95 border-white/10 text-stone-100'
      : 'bg-[#f8f3e6]/95 border-amber-900/15 text-[#2b2118]';

  const handleTouchStart = (e: React.TouchEvent) => {
    if (scale > 1.05) return; // Don't hijack horizontal pan while zoomed in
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
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-[100dvh]' : 'min-h-[calc(100dvh-7.5rem)]',
        containerBg,
        theme === 'dark' ? 'border-white/10' : 'border-amber-900/20'
      )}
    >
      {/* Compact Single-Row Reader Toolbar (no duplicate title/author) */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-4 py-2 border-b shrink-0',
          chromeBg
        )}
      >
        {/* Left: Paper Theme + View Mode */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg p-0.5 border border-current/15">
            {(
              [
                { id: 'cream', label: 'Cream', swatch: 'bg-[#faf4e6]' },
                { id: 'sepia', label: 'Sepia', swatch: 'bg-[#f1e1c6]' },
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
                  theme === opt.id ? 'ring-2 ring-amber-500 scale-105' : 'border-black/20 opacity-75'
                )}
              />
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPreferTwoPage((v) => !v)}
            className="hidden lg:inline-flex gap-1.5 h-8 px-2.5 text-xs"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {preferTwoPage ? '2-Page Spread' : '1-Page'}
          </Button>
        </div>

        {/* Right: Zoom + Reset + Download + Fullscreen */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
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
            className="h-8 w-8"
            onClick={() => setScale((s) => Math.min(2.0, Number((s + 0.1).toFixed(2))))}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-4 h-4" />
          </Button>

          {scale !== 1.0 && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setScale(1.0)}
              title="Fit to screen"
              aria-label="Fit to screen"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          )}

          <Button variant="ghost" size="icon" className="h-8 w-8" asChild title="Download PDF">
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Download PDF">
              <Download className="w-4 h-4" />
            </a>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen reading'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen reading'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {/* Responsive Open-Book Stage */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-auto flex items-start justify-center p-2 sm:p-4 md:p-5 relative"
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
              'relative rounded-lg sm:rounded-xl p-1 sm:p-2 md:p-2.5 my-auto transition-all',
              theme === 'dark'
                ? 'bg-[#1c1626] shadow-[0_20px_60px_rgba(0,0,0,0.7)] ring-1 ring-white/10'
                : 'bg-[#7c5836]/20 shadow-[0_20px_60px_rgba(45,28,12,0.3)] ring-1 ring-amber-950/20'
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
                  'relative overflow-hidden bg-white shadow-inner',
                  rightPageNumber ? 'rounded-l-md lg:border-r lg:border-black/15' : 'rounded-md',
                  theme === 'dark' && 'brightness-90 contrast-105'
                )}
              >
                {rightPageNumber && (
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-black/15 to-transparent z-10" />
                )}
                <Page
                  pageNumber={pageNumber}
                  width={pageWidth}
                  renderTextLayer={true}
                  renderAnnotationLayer={true}
                />
              </div>

              {/* Right Book Page (Desktop >=1024px 2-page spread) */}
              {rightPageNumber && (
                <div
                  className={cn(
                    'relative overflow-hidden bg-white rounded-r-md shadow-inner',
                    theme === 'dark' && 'brightness-90 contrast-105'
                  )}
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-black/15 to-transparent z-10" />
                  <Page
                    pageNumber={rightPageNumber}
                    width={pageWidth}
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                  />
                </div>
              )}
            </Document>
          </div>
        )}
      </div>

      {/* Responsive Bottom Page Controls */}
      <div
        className={cn(
          'px-2.5 sm:px-4 py-2.5 border-t flex items-center justify-between gap-2 shrink-0 pb-safe',
          chromeBg
        )}
      >
        <Button
          variant="outline"
          size="sm"
          onClick={goPrev}
          disabled={pageNumber <= 1}
          className="border-current/20 h-9 px-2.5 sm:px-3.5"
        >
          <ChevronLeft className="w-4 h-4 sm:mr-1" />
          <span className="hidden sm:inline">Previous</span>
        </Button>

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
          <span className="hidden xs:inline">Page</span>
          <input
            type="number"
            min={1}
            max={numPages || 1}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            aria-label="Go to page number"
            className="w-12 sm:w-14 h-8 text-center rounded border border-current/20 bg-transparent font-mono text-xs"
          />
          <span className="opacity-75 whitespace-nowrap">
            {rightPageNumber ? `– ${rightPageNumber}` : ''} of {numPages || '--'}
          </span>
        </form>

        <Button
          variant="outline"
          size="sm"
          onClick={goNext}
          disabled={!numPages || pageNumber + (rightPageNumber ? 1 : 0) >= numPages}
          className="border-current/20 h-9 px-2.5 sm:px-3.5"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-4 h-4 sm:ml-1" />
        </Button>
      </div>
    </div>
  );
}
