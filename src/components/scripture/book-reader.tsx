'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  List,
  Type,
  Volume2,
  Loader2,
  Pause,
  Bookmark,
  Trash2,
  Film,
  ExternalLink,
  Scale,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ShareButton } from '@/components/social/share-button';
import { PdfView, type BookPaperTheme } from '@/components/scripture/cosmic-reader/pdf-view';
import { ScriptureFilmPlayer } from '@/components/scripture/scripture-film-player';
import { getCloudflareApiBase } from '@/lib/cloudflare/client';
import { useAuth } from '@/contexts/auth-context';
import {
  createBookmark,
  deleteBookmark,
  getBookmarks,
  getScriptureProgress,
  saveReadingProgress,
  type BookmarkItem,
} from '@/lib/cloudflare/progress';
import { toast } from 'sonner';
import { generateVerseAudioAction } from '@/lib/ai/ai-actions';
import type { MediaItem } from '@/lib/firebase/media';
import type { BookFilm } from '@/types/scripture';
import { cn } from '@/lib/utils';

interface BookChapter {
  id: string;
  number: number;
  slug?: string;
  title?: { en?: string; sa?: string };
  summary?: { en?: string };
}

interface BookVerse {
  id: string;
  chapterId: string;
  number: number;
  text?: { original?: string; transliteration?: string };
  content?: { sa?: string; en?: string; hi?: string; kn?: string };
  transliteration?: string;
  translations?: { en?: string; hi?: string; kn?: string; [k: string]: string | undefined };
  meaning?: string;
}

interface BookScripture {
  id: string;
  title?: { en?: string; sa?: string };
  description?: { en?: string };
  author?: string;
  tradition?: string;
  yuga?: string;
  coverImage?: string;
  originCountry?: string;
  eraLabel?: string;
  sourceLicense?: string;
  sourceUrl?: string;
}

interface BookReaderProps {
  scripture: BookScripture;
  chapters: BookChapter[];
  verses: BookVerse[];
  mediaItems: MediaItem[];
  films?: BookFilm[];
  initialChapterId?: string;
}

interface BookPageItem {
  chapterNumber: number;
  chapterTitle: string;
  verses: BookVerse[];
  isChapterStart: boolean;
}

function resolveMediaReadUrl(item: MediaItem): string {
  if (item.id && (item.storagePath?.startsWith('kv:') || item.fileType === 'pdf')) {
    return `${getCloudflareApiBase()}/api/media/${encodeURIComponent(item.id)}/file`;
  }
  return item.fileUrl;
}

function formatVolumeLabel(raw: string): string {
  return raw
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function VerseListenButton({ text }: { text: string }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const toggle = async () => {
    if (status === 'playing' && audioEl) {
      audioEl.pause();
      setStatus('idle');
      return;
    }
    setStatus('loading');
    const res = await generateVerseAudioAction(text);
    if (res.audio) {
      const el = new Audio(res.audio);
      el.onended = () => setStatus('idle');
      el.onerror = () => setStatus('idle');
      setAudioEl(el);
      await el.play().catch(() => setStatus('idle'));
      setStatus('playing');
    } else {
      setStatus('idle');
    }
  };

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={toggle}
      disabled={status === 'loading'}
      className="h-7 px-2 text-xs opacity-75 hover:opacity-100"
    >
      {status === 'loading' ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
      ) : status === 'playing' ? (
        <Pause className="w-3.5 h-3.5 mr-1" />
      ) : (
        <Volume2 className="w-3.5 h-3.5 mr-1" />
      )}
      {status === 'playing' ? 'Pause' : 'Listen'}
    </Button>
  );
}

export function BookReader({
  scripture,
  chapters,
  verses,
  mediaItems,
  films = [],
  initialChapterId,
}: BookReaderProps) {
  const { user } = useAuth();
  const pdfBooks = useMemo(
    () => mediaItems.filter((m) => m.fileType === 'pdf' || m.fileName?.toLowerCase().endsWith('.pdf')),
    [mediaItems]
  );

  const hasPdf = pdfBooks.length > 0;
  const hasText = verses.length > 0 || chapters.length > 0;
  const hasFilms = films.length > 0;

  const [editionMode, setEditionMode] = useState<'pdf' | 'text' | 'film'>(
    initialChapterId && hasText ? 'text' : hasPdf ? 'pdf' : hasText ? 'text' : hasFilms ? 'film' : 'text'
  );
  const [activePdfIndex, setActivePdfIndex] = useState(0);
  const [paperTheme, setPaperTheme] = useState<BookPaperTheme>('cream');
  const [fontSize, setFontSize] = useState(17);
  const [lang, setLang] = useState<'en' | 'hi' | 'kn'>('en');
  const [showToc, setShowToc] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [savedPdfPage, setSavedPdfPage] = useState<number | undefined>(undefined);
  const [pdfCurrentPage, setPdfCurrentPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const sessionStartRef = useRef(Date.now());

  // Build book pages cleanly from chapters & verses (2 verses per physical page)
  const bookPages = useMemo<BookPageItem[]>(() => {
    const pages: BookPageItem[] = [];
    const VERSES_PER_PAGE = 2;

    if (chapters.length === 0 && verses.length > 0) {
      for (let i = 0; i < verses.length; i += VERSES_PER_PAGE) {
        pages.push({
          chapterNumber: 1,
          chapterTitle: scripture.title?.en || 'Text',
          verses: verses.slice(i, i + VERSES_PER_PAGE),
          isChapterStart: i === 0,
        });
      }
      return pages;
    }

    chapters.forEach((ch) => {
      const chVerses = verses.filter((v) => v.chapterId === ch.id);
      const chTitle = ch.title?.en || `Chapter ${ch.number}`;
      if (chVerses.length === 0) {
        pages.push({
          chapterNumber: ch.number,
          chapterTitle: chTitle,
          verses: [],
          isChapterStart: true,
        });
        return;
      }
      for (let i = 0; i < chVerses.length; i += VERSES_PER_PAGE) {
        pages.push({
          chapterNumber: ch.number,
          chapterTitle: chTitle,
          verses: chVerses.slice(i, i + VERSES_PER_PAGE),
          isChapterStart: i === 0,
        });
      }
    });

    return pages;
  }, [chapters, verses, scripture.title?.en]);

  const initialSpreadIndex = useMemo(() => {
    if (!initialChapterId || bookPages.length === 0) return 0;
    const targetChapter = chapters.find(
      (c) => c.id === initialChapterId || c.slug === initialChapterId || String(c.number) === initialChapterId
    );
    if (!targetChapter) return 0;
    const idx = bookPages.findIndex((p) => p.chapterNumber === targetChapter.number);
    if (idx < 0) return 0;
    return idx % 2 === 0 ? idx : idx - 1;
  }, [initialChapterId, chapters, bookPages]);

  const [pageCursor, setPageCursor] = useState(initialSpreadIndex);
  const [twoPageSpread, setTwoPageSpread] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setTwoPageSpread(true);
    }
  }, []);

  useEffect(() => {
    setPageCursor(initialSpreadIndex);
  }, [initialSpreadIndex]);

  // Apply saved local typography preference & fetch D1 reading progress + bookmarks
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('malola_reading_prefs');
        if (raw) {
          const prefs = JSON.parse(raw);
          const map: Record<string, number> = { small: 15, medium: 17, large: 20, xlarge: 23 };
          if (prefs.fontSize && map[prefs.fontSize]) setFontSize(map[prefs.fontSize]);
        }
      } catch {}
    }

    if (!user) return;
    let cancelled = false;
    Promise.all([getScriptureProgress(scripture.id), getBookmarks(scripture.id)]).then(
      ([progress, bms]) => {
        if (cancelled) return;
        setBookmarks(bms);
        if (progress && progress.currentPage > 1) {
          if (hasPdf && (!progress.chapterId || editionMode === 'pdf')) {
            setSavedPdfPage(progress.currentPage);
            setPdfCurrentPage(progress.currentPage);
          } else if (!initialChapterId && bookPages.length > 0) {
            const targetIdx = Math.min(bookPages.length - 1, progress.currentPage - 1);
            setPageCursor(targetIdx % 2 === 1 ? targetIdx - 1 : targetIdx);
          }
        }
      }
    );

    return () => {
      cancelled = true;
    };
  }, [user, scripture.id]);

  // Debounced auto-save progress to Cloudflare D1
  useEffect(() => {
    if (!user) return;
    const currentPage = editionMode === 'pdf' ? pdfCurrentPage : pageCursor + 1;
    const totalPages = editionMode === 'pdf' ? Math.max(1, pdfTotalPages) : Math.max(1, bookPages.length);
    if (currentPage < 1 || totalPages < 1) return;

    const timer = setTimeout(() => {
      const elapsedMins = Math.floor((Date.now() - sessionStartRef.current) / 60_000);
      if (elapsedMins > 0) sessionStartRef.current = Date.now();
      void saveReadingProgress({
        scriptureId: scripture.id,
        mediaId: editionMode === 'pdf' ? pdfBooks[activePdfIndex]?.id : undefined,
        currentPage,
        totalPages,
        deltaMinutes: elapsedMins > 0 ? elapsedMins : undefined,
      }).catch(() => {});
    }, 1200);

    return () => clearTimeout(timer);
  }, [user, scripture.id, editionMode, pdfCurrentPage, pdfTotalPages, pageCursor, bookPages.length, activePdfIndex, pdfBooks]);

  const handleBookmarkCurrentPage = async () => {
    if (!user) {
      toast.info('Sign in to save page bookmarks across devices');
      return;
    }
    const currentPage = editionMode === 'pdf' ? pdfCurrentPage : pageCursor + 1;
    const label = `${bookTitle} • p.${currentPage}`;
    try {
      const id = await createBookmark({
        scriptureId: scripture.id,
        pageNumber: currentPage,
        label,
      });
      setBookmarks((prev) => [
        {
          id,
          scriptureId: scripture.id,
          pageNumber: currentPage,
          label,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      toast.success(`Bookmarked Page ${currentPage}`);
    } catch {
      toast.error('Failed to save bookmark');
    }
  };

  const handleRemoveBookmark = async (id: string) => {
    try {
      await deleteBookmark(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      toast.success('Bookmark removed');
    } catch {
      toast.error('Could not remove bookmark');
    }
  };

  const step = twoPageSpread && bookPages.length > 1 ? 2 : 1;

  useEffect(() => {
    if (editionMode !== 'text') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setPageCursor((p) => Math.max(0, p - step));
      if (e.key === 'ArrowRight') {
        setPageCursor((p) => (p + step < bookPages.length ? p + step : p));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editionMode, step, bookPages.length]);

  const bookTitle = scripture.title?.en || 'Sacred Book';
  const activePdf = pdfBooks[activePdfIndex];

  const pageSurface =
    paperTheme === 'cream'
      ? 'bg-[#faf4e6] text-[#2a2016] border-amber-900/15'
      : paperTheme === 'sepia'
        ? 'bg-[#f1e1c6] text-[#352414] border-amber-950/20'
        : 'bg-[#171222] text-stone-100 border-white/10';

  const stageSurface =
    paperTheme === 'cream'
      ? 'bg-[#e7dec9]'
      : paperTheme === 'sepia'
        ? 'bg-[#dec8a6]'
        : 'bg-[#0b0713]';

  const leftPage = bookPages[pageCursor];
  const rightPage = twoPageSpread && pageCursor + 1 < bookPages.length ? bookPages[pageCursor + 1] : null;

  const renderTextPage = (page: BookPageItem, displayPageNumber: number) => (
    <div className="flex flex-col justify-between h-full min-h-[540px] px-6 py-7 md:px-10 md:py-9 font-serif">
      <div>
        {/* Running Book Header */}
        <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] opacity-55 border-b border-current/15 pb-2 mb-6">
          <span className="truncate">{bookTitle}</span>
          <span className="truncate ml-2">Ch. {page.chapterNumber}</span>
        </div>

        {page.isChapterStart && (
          <div className="text-center mb-7 pb-4 border-b border-current/15">
            <p className="text-xs uppercase tracking-[0.25em] text-amber-700 dark:text-amber-400 font-semibold mb-1">
              Chapter {page.chapterNumber}
            </p>
            <h2 className="text-2xl md:text-3xl font-bold leading-tight">{page.chapterTitle}</h2>
          </div>
        )}

        {page.verses.length === 0 ? (
          <p className="text-center italic opacity-60 py-16">
            Chapter text has not been transcribed yet.
          </p>
        ) : (
          <div className="space-y-7">
            {page.verses.map((v) => {
              const original = v.text?.original || v.content?.sa || '';
              const translit = v.transliteration || v.text?.transliteration || '';
              const translation =
                v.translations?.[lang] ||
                v.content?.[lang] ||
                v.translations?.en ||
                v.content?.en ||
                '';

              return (
                <div key={v.id} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-amber-600/10 text-amber-800 dark:text-amber-300">
                      Verse {v.number}
                    </span>
                    {(translation || original) && (
                      <VerseListenButton text={translation || original} />
                    )}
                  </div>

                  {original && (
                    <p
                      className="text-center leading-relaxed font-semibold whitespace-pre-line"
                      style={{ fontSize: `${fontSize + 2}px` }}
                    >
                      {original}
                    </p>
                  )}

                  {translit && (
                    <p className="text-center text-xs italic opacity-70 leading-relaxed">
                      {translit}
                    </p>
                  )}

                  {translation && (
                    <p className="leading-relaxed" style={{ fontSize: `${fontSize}px` }}>
                      {translation}
                    </p>
                  )}

                  {v.meaning && (
                    <p className="text-xs opacity-75 border-l-2 border-amber-600/40 pl-3 italic leading-relaxed">
                      {v.meaning}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Physical Page Number */}
      <div className="pt-5 mt-6 border-t border-current/10 flex items-center justify-center text-xs opacity-60 font-mono">
        — {displayPageNumber} —
      </div>
    </div>
  );

  return (
    <div className={cn('min-h-screen flex flex-col transition-colors duration-300', stageSurface)}>
      {/* Single Compact Sticky Top Book Navigation Bar */}
      <div
        className={cn(
          'bg-background/95 backdrop-blur-md border-b border-border/60 sticky top-0 pt-safe z-40'
        )}
      >
        <div className="mx-auto px-3 sm:px-5 py-2.5 max-w-[1440px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-none">
            <Button variant="ghost" size="sm" asChild className="px-2 shrink-0 h-8">
              <Link href="/scriptures">
                <ArrowLeft className="w-4 h-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Library</span>
              </Link>
            </Button>
            <div className="min-w-0 flex-1">
              <h1 className="font-headline font-bold text-sm sm:text-base md:text-lg text-foreground truncate leading-tight">
                {bookTitle}
              </h1>
              <p className="text-[11px] sm:text-xs text-muted-foreground truncate leading-tight">
                {scripture.author ? `By ${scripture.author}` : scripture.tradition || 'MALOLA Library'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap justify-end">
            {/* Edition switcher: PDF / Text / AI Short Film */}
            {(Number(hasPdf) + Number(hasText) + Number(hasFilms) > 1) && (
              <div className="flex rounded-lg border border-border/60 p-0.5 bg-muted/40">
                {hasFilms && (
                  <Button
                    size="sm"
                    variant={editionMode === 'film' ? 'default' : 'ghost'}
                    onClick={() => setEditionMode('film')}
                    className="h-7 text-xs gap-1.5"
                  >
                    <Film className="w-3.5 h-3.5" />
                    Watch Film ({films.length})
                  </Button>
                )}
                {hasPdf && (
                  <Button
                    size="sm"
                    variant={editionMode === 'pdf' ? 'default' : 'ghost'}
                    onClick={() => setEditionMode('pdf')}
                    className="h-7 text-xs gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Book PDF
                  </Button>
                )}
                {hasText && (
                  <Button
                    size="sm"
                    variant={editionMode === 'text' ? 'default' : 'ghost'}
                    onClick={() => setEditionMode('text')}
                    className="h-7 text-xs gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Text Edition
                  </Button>
                )}
              </div>
            )}

            {/* Multi-PDF Volume Selector */}
            {editionMode === 'pdf' && pdfBooks.length > 1 && (
              <select
                value={activePdfIndex}
                onChange={(e) => setActivePdfIndex(Number(e.target.value))}
                className="h-8 max-w-[160px] sm:max-w-[240px] rounded-md bg-muted/50 border border-border/60 px-2 text-xs text-foreground truncate"
              >
                {pdfBooks.map((pdf, idx) => (
                  <option key={pdf.id || idx} value={idx}>
                    {formatVolumeLabel(pdf.title || pdf.fileName || `Volume ${idx + 1}`)}
                  </option>
                ))}
              </select>
            )}

            {/* Text Edition Controls */}
            {editionMode === 'text' && chapters.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowToc((v) => !v)}
                className="h-8 text-xs gap-1.5"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Contents</span> ({chapters.length})
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleBookmarkCurrentPage}
              className="h-8 px-2.5 text-xs gap-1.5"
              title="Bookmark current page"
              aria-label="Bookmark current page"
            >
              <Bookmark className="w-3.5 h-3.5 text-primary" />
              <span className="hidden md:inline">Bookmark</span>
            </Button>

            {bookmarks.length > 0 && (
              <Button
                variant={showBookmarks ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setShowBookmarks((v) => !v)}
                className="h-8 text-xs"
              >
                Saved ({bookmarks.length})
              </Button>
            )}

            <ShareButton
              title={bookTitle}
              text={`Read ${bookTitle} on MALOLA`}
              hashtags={['Spirituality', bookTitle.replace(/\s+/g, '')]}
            />
          </div>
        </div>

        {/* Inline Chapter Jump Bar (inside the book, not separate chapter pages) */}
        {editionMode === 'text' && showToc && (
          <div className="border-t border-border/50 bg-background/95 px-4 py-3">
            <div className="container mx-auto max-w-7xl flex flex-wrap gap-2">
              {chapters.map((ch) => {
                const startPageIdx = bookPages.findIndex((p) => p.chapterNumber === ch.number);
                return (
                  <Button
                    key={ch.id}
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      if (startPageIdx >= 0) {
                        setPageCursor(twoPageSpread && startPageIdx % 2 === 1 ? startPageIdx - 1 : startPageIdx);
                      }
                      setShowToc(false);
                    }}
                    className="text-xs h-7"
                  >
                    {ch.number}. {ch.title?.en || `Chapter ${ch.number}`}
                  </Button>
                );
              })}
            </div>
          </div>
        )}
        {/* Inline Saved Bookmarks Drawer (kept inside sticky header) */}
        {showBookmarks && bookmarks.length > 0 && (
          <div className="border-t border-border/50 bg-background/95 px-4 py-3">
            <div className="container mx-auto max-w-7xl flex flex-wrap gap-2">
              {bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border/60 bg-muted/40 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (editionMode === 'pdf') {
                        setSavedPdfPage(bm.pageNumber);
                        setPdfCurrentPage(bm.pageNumber);
                      } else {
                        const idx = Math.max(0, Math.min(bookPages.length - 1, bm.pageNumber - 1));
                        setPageCursor(twoPageSpread && idx % 2 === 1 ? idx - 1 : idx);
                      }
                      setShowBookmarks(false);
                    }}
                    className="font-medium hover:text-primary"
                  >
                    Page {bm.pageNumber}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveBookmark(bm.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Delete bookmark"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

        {/* Main Book Reading Stage */}
      <div
        className={cn(
          'flex-1 w-full mx-auto px-2 sm:px-4 md:px-5 py-2 sm:py-2.5 pb-4',
          editionMode === 'pdf' ? 'max-w-[1560px]' : 'max-w-6xl'
        )}
      >
        {editionMode === 'film' && hasFilms ? (
          <ScriptureFilmPlayer
            films={films}
            onSwitchToBook={hasPdf || hasText ? () => setEditionMode(hasPdf ? 'pdf' : 'text') : undefined}
          />
        ) : editionMode === 'pdf' && activePdf ? (
          <PdfView
            url={resolveMediaReadUrl(activePdf)}
            title={activePdf.title || bookTitle}
            author={scripture.author}
            paperTheme={paperTheme}
            onThemeChange={setPaperTheme}
            initialPage={savedPdfPage}
            onPageChange={(page, total) => {
              setPdfCurrentPage(page);
              setPdfTotalPages(total);
            }}
          />
        ) : hasText && bookPages.length > 0 ? (
          <div className="space-y-4">
            {/* Book Text Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-background/85 backdrop-blur-sm border border-border/50">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Paper:</span>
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
                    onClick={() => setPaperTheme(opt.id)}
                    title={opt.label}
                    className={cn(
                      'w-6 h-6 rounded border',
                      opt.swatch,
                      paperTheme === opt.id ? 'ring-2 ring-primary' : 'border-black/20 opacity-75'
                    )}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value as 'en' | 'hi' | 'kn')}
                  className="h-7 rounded border border-border/60 bg-background px-2 text-xs"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="kn">Kannada</option>
                </select>

                <div className="flex items-center gap-1 border border-border/60 rounded px-1.5 h-7">
                  <Type className="w-3 h-3 opacity-60" />
                  <button
                    type="button"
                    onClick={() => setFontSize((f) => Math.max(14, f - 1))}
                    className="px-1.5 text-xs font-bold"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontSize((f) => Math.min(24, f + 1))}
                    className="px-1.5 text-xs font-bold"
                  >
                    A+
                  </button>
                </div>

                {bookPages.length > 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTwoPageSpread((v) => !v)}
                    className="hidden lg:inline-flex h-7 text-xs"
                  >
                    {twoPageSpread ? '2-Page Book' : '1-Page'}
                  </Button>
                )}
              </div>
            </div>

            {/* Physical Hardcover Two-Page Book Frame */}
            <div
              className={cn(
                'rounded-2xl p-2 md:p-3 shadow-[0_28px_80px_rgba(0,0,0,0.35)] border',
                paperTheme === 'dark'
                  ? 'bg-[#20192d] border-white/10'
                  : 'bg-[#6b4827]/25 border-amber-950/25'
              )}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${pageCursor}-${twoPageSpread}`}
                  initial={{ opacity: 0.4, rotateY: -4 }}
                  animate={{ opacity: 1, rotateY: 0 }}
                  exit={{ opacity: 0.4, rotateY: 4 }}
                  transition={{ duration: 0.25 }}
                  className={cn(
                    'grid gap-0 rounded-xl overflow-hidden',
                    rightPage ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 max-w-3xl mx-auto'
                  )}
                >
                  {leftPage && (
                    <div
                      className={cn(
                        'relative border',
                        pageSurface,
                        rightPage ? 'lg:border-r lg:border-black/15' : 'rounded-xl'
                      )}
                    >
                      {rightPage && (
                        <div className="hidden lg:block pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-black/10 to-transparent" />
                      )}
                      {renderTextPage(leftPage, pageCursor + 1)}
                    </div>
                  )}

                  {rightPage && (
                    <div className={cn('relative border hidden lg:block', pageSurface)}>
                      <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-black/10 to-transparent" />
                      {renderTextPage(rightPage, pageCursor + 2)}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Bottom Page Turn Controls */}
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-background/85 backdrop-blur-sm border border-border/50">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPageCursor((p) => Math.max(0, p - step))}
                disabled={pageCursor === 0}
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Previous Page
              </Button>

              <span className="text-sm font-serif text-muted-foreground">
                Page {pageCursor + 1}
                {rightPage ? `–${pageCursor + 2}` : ''} of {bookPages.length}
              </span>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setPageCursor((p) => (p + step < bookPages.length ? p + step : p))}
                disabled={pageCursor + step >= bookPages.length}
              >
                Next Page
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="max-w-lg mx-auto text-center py-20 px-6 rounded-2xl bg-background/90 border border-border/50 space-y-4">
            <BookOpen className="w-12 h-12 text-primary mx-auto opacity-80" />
            <h2 className="text-2xl font-serif font-bold">This book has no uploaded pages yet</h2>
            <p className="text-sm text-muted-foreground">
              {scripture.description?.en || 'An administrator can upload a PDF book from the Admin Panel.'}
            </p>
            <Button asChild>
              <Link href="/scriptures">Browse Available Books</Link>
            </Button>
          </div>
        )}

        {/* Edition Source & License Attribution (paper-matched contrast) */}
        {(scripture.sourceLicense || scripture.sourceUrl || scripture.originCountry || scripture.eraLabel) && (
          <div
            className={cn(
              'mt-3 px-4 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs',
              paperTheme === 'dark'
                ? 'bg-white/5 border-white/10 text-stone-300'
                : 'bg-[#f8f3e6] border-amber-900/15 text-[#4a3726]'
            )}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 font-semibold',
                  paperTheme === 'dark' ? 'text-stone-100' : 'text-[#2b1d10]'
                )}
              >
                <Scale className="w-3.5 h-3.5 text-amber-600" />
                {scripture.sourceLicense || 'Public Domain'}
              </span>
              {scripture.originCountry && (
                <span>Origin: {scripture.originCountry}</span>
              )}
              {scripture.eraLabel && (
                <span>Era: {scripture.eraLabel}</span>
              )}
            </div>
            {scripture.sourceUrl && (
              <a
                href={scripture.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  'inline-flex items-center gap-1 font-semibold hover:underline',
                  paperTheme === 'dark' ? 'text-amber-400' : 'text-amber-800'
                )}
              >
                View Source Edition
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
