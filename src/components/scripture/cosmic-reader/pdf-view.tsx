'use client';

import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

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
  title,
  author,
  paperTheme: controlledTheme,
  onThemeChange,
  initialPage,
  onPageChange,
}: PdfViewProps) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.0);
  const [isTwoPage, setIsTwoPage] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setIsTwoPage(true);
    }
  }, []);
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

  const effectiveTwoPage = isTwoPage && (numPages || 1) > 1;
  const step = effectiveTwoPage ? 2 : 1;

  const goPrev = () => {
    setPageNumber((p) => Math.max(1, p - step));
  };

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

  const pageWidth = isFullscreen ? 500 * scale : (effectiveTwoPage ? 410 : 560) * scale;

  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl overflow-hidden border shadow-2xl transition-colors duration-300',
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen' : 'min-h-[78vh]',
        containerBg,
        theme === 'dark' ? 'border-white/10' : 'border-amber-900/20'
      )}
    >
      {/* Book Toolbar */}
      <div className={cn('flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b', chromeBg)}>
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-amber-600/15 text-amber-700 dark:text-amber-400">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-serif font-bold text-base truncate">{title || 'Sacred Book'}</h3>
            {author && <p className="text-xs opacity-70 truncate">By {author}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Paper Theme Switcher */}
          <div className="flex items-center gap-1 rounded-lg p-1 border border-current/15">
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
                className={cn(
                  'w-6 h-6 rounded border transition-transform',
                  opt.swatch,
                  theme === opt.id ? 'ring-2 ring-amber-500 scale-105' : 'border-black/20 opacity-75'
                )}
              />
            ))}
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsTwoPage((v) => !v)}
            className="hidden lg:inline-flex gap-1.5 text-xs"
          >
            <BookOpen className="w-4 h-4" />
            {isTwoPage ? '2-Page Book' : '1-Page'}
          </Button>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.1).toFixed(2))))}
              title="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </Button>
            <span className="text-xs font-mono w-11 text-center">{Math.round(scale * 100)}%</span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setScale((s) => Math.min(1.8, Number((s + 0.1).toFixed(2))))}
              title="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </Button>
          </div>

          <Button variant="ghost" size="icon" asChild title="Download / Open raw PDF">
            <a href={url} target="_blank" rel="noopener noreferrer">
              <Download className="w-4 h-4" />
            </a>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsFullscreen((f) => !f)}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen reading'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </Button>
        </div>
      </div>

      {/* Physical Open-Book Stage */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-4 md:p-8 relative">
        {isLoading && !loadError && (
          <div className="absolute inset-0 flex items-center justify-center z-20 bg-inherit/80 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 text-amber-600 animate-spin" />
              <p className="text-sm font-serif opacity-80">Opening book pages...</p>
            </div>
          </div>
        )}

        {loadError ? (
          <div className="max-w-md text-center p-8 rounded-2xl border border-current/15 bg-black/5 space-y-4">
            <p className="font-serif text-lg font-semibold">Could not render PDF inline</p>
            <p className="text-xs opacity-75 break-words">{loadError}</p>
            <div className="flex justify-center gap-2">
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
              'relative rounded-xl p-2 md:p-4 transition-all',
              theme === 'dark'
                ? 'bg-[#1c1626] shadow-[0_25px_70px_rgba(0,0,0,0.75)] ring-1 ring-white/10'
                : 'bg-[#7c5836]/20 shadow-[0_25px_70px_rgba(45,28,12,0.35)] ring-1 ring-amber-950/20'
            )}
          >
            <Document
              key={`${url}-${reloadNonce}`}
              file={url}
              onLoadSuccess={onDocumentLoadSuccess}
              onLoadError={onDocumentLoadError}
              loading={null}
              className="flex flex-col lg:flex-row items-stretch justify-center gap-0"
            >
              {/* Left Book Page */}
              <div
                className={cn(
                  'relative overflow-hidden bg-white shadow-inner',
                  rightPageNumber ? 'rounded-l-lg lg:border-r lg:border-black/15' : 'rounded-lg',
                  theme === 'dark' && 'brightness-90 contrast-105'
                )}
              >
                {rightPageNumber && (
                  <div className="hidden lg:block pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-black/15 to-transparent z-10" />
                )}
                <Page
                  pageNumber={pageNumber}
                  width={pageWidth}
                  renderTextLayer={true}
                  renderAnnotationLayer={true}
                />
              </div>

              {/* Right Book Page (Desktop 2-page spread) */}
              {rightPageNumber && (
                <div
                  className={cn(
                    'hidden lg:block relative overflow-hidden bg-white rounded-r-lg shadow-inner',
                    theme === 'dark' && 'brightness-90 contrast-105'
                  )}
                >
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-black/15 to-transparent z-10" />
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

      {/* Book Page Footer Controls */}
      <div className={cn('px-4 py-3 border-t flex flex-wrap items-center justify-between gap-3', chromeBg)}>
        <Button
          variant="outline"
          size="sm"
          onClick={goPrev}
          disabled={pageNumber <= 1}
          className="border-current/20"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Previous Page
        </Button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = parseInt(pageInput, 10);
            if (Number.isFinite(parsed) && numPages) {
              setPageNumber(Math.min(numPages, Math.max(1, parsed)));
            }
          }}
          className="flex items-center gap-2 text-sm font-serif"
        >
          <span>Page</span>
          <input
            type="number"
            min={1}
            max={numPages || 1}
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            className="w-14 h-8 text-center rounded border border-current/20 bg-transparent font-mono text-xs"
          />
          <span className="opacity-75">
            {rightPageNumber ? `– ${rightPageNumber}` : ''} of {numPages || '--'}
          </span>
        </form>

        <Button
          variant="outline"
          size="sm"
          onClick={goNext}
          disabled={!numPages || pageNumber + (rightPageNumber ? 1 : 0) >= numPages}
          className="border-current/20"
        >
          Next Page
          <ChevronRight className="w-4 h-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}
