'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, Clock, Film, Globe, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/contexts/auth-context';
import {
  FILM_LANGUAGE_LABELS,
  extractYouTubeVideoId,
  formatDuration,
  formatReadMinutes,
  getWatchProgress,
  saveWatchProgress,
} from '@/lib/cloudflare/films';
import type { BookFilm, FilmLanguage } from '@/types/scripture';
import { cn } from '@/lib/utils';

interface ScriptureFilmPlayerProps {
  films: BookFilm[];
  onSwitchToBook?: () => void;
  bookHref?: string;
}

const LANG_PRIORITY: FilmLanguage[] = ['en', 'hi', 'kn', 'sa'];

export function ScriptureFilmPlayer({ films, onSwitchToBook, bookHref }: ScriptureFilmPlayerProps) {
  const { user } = useAuth();
  const availableLanguages = useMemo(() => {
    const present = new Set(films.map((f) => f.language));
    return LANG_PRIORITY.filter((l) => present.has(l));
  }, [films]);

  const [selectedLang, setSelectedLang] = useState<FilmLanguage>(() => availableLanguages[0] || 'en');
  const filteredFilms = useMemo(
    () => films.filter((f) => f.language === selectedLang),
    [films, selectedLang]
  );
  const [activeFilmId, setActiveFilmId] = useState<string>(() => filteredFilms[0]?.id || films[0]?.id || '');
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedRef = useRef<number>(0);

  useEffect(() => {
    if (availableLanguages.length > 0 && !availableLanguages.includes(selectedLang)) {
      setSelectedLang(availableLanguages[0]);
    }
  }, [availableLanguages, selectedLang]);

  useEffect(() => {
    if (filteredFilms.length > 0 && !filteredFilms.some((f) => f.id === activeFilmId)) {
      setActiveFilmId(filteredFilms[0].id);
    }
  }, [filteredFilms, activeFilmId]);

  const activeFilm = useMemo(
    () => filteredFilms.find((f) => f.id === activeFilmId) || filteredFilms[0] || films[0],
    [filteredFilms, activeFilmId, films]
  );

  useEffect(() => {
    if (!user || !activeFilm) return;
    let cancelled = false;
    getWatchProgress(activeFilm.id)
      .then((items) => {
        if (cancelled || items.length === 0) return;
        const p = items[0];
        if (p.completed) {
          setCompletedIds((prev) => new Set(prev).add(activeFilm.id));
        }
        if (videoRef.current && p.positionSeconds > 5 && !p.completed) {
          videoRef.current.currentTime = p.positionSeconds;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, activeFilm?.id]);

  const handleTimeUpdate = () => {
    if (!user || !activeFilm || !videoRef.current) return;
    const pos = Math.floor(videoRef.current.currentTime);
    if (pos - lastSavedRef.current < 15) return;
    lastSavedRef.current = pos;
    saveWatchProgress({ filmId: activeFilm.id, positionSeconds: pos })
      .then((res) => {
        if (res.completed) {
          setCompletedIds((prev) => new Set(prev).add(activeFilm.id));
        }
      })
      .catch(() => {});
  };

  const handleMarkComplete = async () => {
    if (!user || !activeFilm) return;
    try {
      await saveWatchProgress({
        filmId: activeFilm.id,
        positionSeconds: activeFilm.durationSeconds || 180,
        completed: true,
      });
      setCompletedIds((prev) => new Set(prev).add(activeFilm.id));
    } catch {
      // non-fatal
    }
  };

  if (!activeFilm) {
    return (
      <Card className="p-8 text-center border-border bg-card">
        <Film className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">No AI short film published for this book yet.</p>
      </Card>
    );
  }

  const youtubeId =
    activeFilm.videoProvider === 'youtube' ? extractYouTubeVideoId(activeFilm.videoUrl) : null;
  const isVertical = activeFilm.aspectRatio === '9:16';
  const isCompleted = completedIds.has(activeFilm.id);

  return (
    <div className="space-y-6">
      {/* Language & Episode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {availableLanguages.map((lang) => (
            <Button
              key={lang}
              size="sm"
              variant={selectedLang === lang ? 'default' : 'outline'}
              onClick={() => setSelectedLang(lang)}
              className="h-8 text-xs gap-1.5"
            >
              <Globe className="w-3.5 h-3.5" />
              {FILM_LANGUAGE_LABELS[lang]}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Clock className="w-3.5 h-3.5 text-primary" />
          <span>{formatDuration(activeFilm.durationSeconds)}</span>
          {activeFilm.estimatedReadMinutes ? (
            <>
              <span>•</span>
              <span>Saves ~{formatReadMinutes(activeFilm.estimatedReadMinutes)}</span>
            </>
          ) : null}
        </div>
      </div>

      {/* Video Player Stage */}
      <div
        className={cn(
          'mx-auto overflow-hidden rounded-2xl border border-border bg-black shadow-xl',
          isVertical ? 'max-w-sm aspect-[9/16]' : 'w-full aspect-video'
        )}
      >
        {youtubeId ? (
          <iframe
            key={activeFilm.id}
            src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?rel=0&modestbranding=1`}
            title={activeFilm.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        ) : (
          <video
            key={activeFilm.id}
            ref={videoRef}
            controls
            playsInline
            poster={activeFilm.thumbnailUrl}
            src={activeFilm.videoUrl}
            onTimeUpdate={handleTimeUpdate}
            onEnded={handleMarkComplete}
            className="w-full h-full object-contain bg-black"
          >
            {activeFilm.captionsVttUrl && (
              <track
                kind="captions"
                src={activeFilm.captionsVttUrl}
                srcLang={activeFilm.language}
                label={FILM_LANGUAGE_LABELS[activeFilm.language]}
                default
              />
            )}
          </video>
        )}
      </div>

      {/* Film Meta & Key Takeaways */}
      <Card className="p-5 sm:p-6 bg-card border-border space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="bg-primary/10 text-primary text-xs">
                {FILM_LANGUAGE_LABELS[activeFilm.language]}
              </Badge>
              <Badge variant="outline" className="text-xs">
                {formatDuration(activeFilm.durationSeconds)} Film
              </Badge>
              {isCompleted && (
                <Badge className="bg-emerald-600 text-white text-xs gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Watched
                </Badge>
              )}
            </div>
            <h2 className="font-headline text-xl sm:text-2xl font-bold text-foreground">
              {activeFilm.title}
            </h2>
            {activeFilm.synopsis && (
              <p className="text-sm text-muted-foreground leading-relaxed">{activeFilm.synopsis}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {user && !isCompleted && (
              <Button variant="outline" size="sm" onClick={handleMarkComplete} className="gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Mark Watched
              </Button>
            )}
            {onSwitchToBook && (
              <Button size="sm" onClick={onSwitchToBook} className="gap-1.5 font-semibold">
                <BookOpen className="w-4 h-4" /> Read Full Book
              </Button>
            )}
            {!onSwitchToBook && bookHref && (
              <Button asChild size="sm" className="gap-1.5 font-semibold">
                <Link href={bookHref}>
                  <BookOpen className="w-4 h-4" /> Read Full Book
                </Link>
              </Button>
            )}
          </div>
        </div>

        {activeFilm.keyTakeaways && activeFilm.keyTakeaways.length > 0 && (
          <div className="pt-4 border-t border-border/60 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Key Takeaways (Quick Study)
            </h3>
            <ul className="space-y-2">
              {activeFilm.keyTakeaways.map((point, idx) => (
                <li key={idx} className="text-sm text-foreground flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Episode Picker (when book has multiple films/chapters in this language) */}
      {filteredFilms.length > 1 && (
        <div className="space-y-2.5">
          <h3 className="text-sm font-semibold text-foreground">More Films for This Book</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredFilms.map((film) => (
              <button
                key={film.id}
                type="button"
                onClick={() => setActiveFilmId(film.id)}
                className={cn(
                  'text-left p-3 rounded-xl border transition-colors bg-card',
                  film.id === activeFilm.id
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-primary/50'
                )}
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span>{film.chapterId ? 'Chapter Recap' : 'Full Summary'}</span>
                  <span>{formatDuration(film.durationSeconds)}</span>
                </div>
                <p className="text-sm font-semibold text-foreground line-clamp-1">{film.title}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
