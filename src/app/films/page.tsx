'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Clock, Film, Globe, Play, Search, X } from 'lucide-react';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { ScriptureFilmPlayer } from '@/components/scripture/scripture-film-player';
import {
  FILM_LANGUAGE_LABELS,
  formatDuration,
  formatReadMinutes,
  getFilmThumbnail,
  getFilms,
} from '@/lib/cloudflare/films';
import { getScriptureHref } from '@/lib/navigation/routes';
import type { BookFilm, FilmLanguage } from '@/types/scripture';

export default function FilmsPage() {
  const [films, setFilms] = useState<BookFilm[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLang, setSelectedLang] = useState<FilmLanguage>('en');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilm, setActiveFilm] = useState<BookFilm | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getFilms()
      .then((data) => {
        if (!cancelled) setFilms(data);
      })
      .catch(() => {
        if (!cancelled) setFilms([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const availableCountries = useMemo(
    () => Array.from(new Set(films.map((f) => f.originCountry || 'India'))).sort(),
    [films]
  );

  const filteredFilms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return films.filter((film) => {
      const matchesLang = film.language === selectedLang;
      const matchesCountry =
        selectedCountry === 'all' || (film.originCountry || 'India') === selectedCountry;
      const matchesQuery =
        !q ||
        film.title.toLowerCase().includes(q) ||
        film.synopsis.toLowerCase().includes(q) ||
        (film.scriptureTitle || '').toLowerCase().includes(q) ||
        (film.tradition || '').toLowerCase().includes(q);
      return matchesLang && matchesCountry && matchesQuery;
    });
  }, [films, selectedLang, selectedCountry, searchQuery]);

  const activeBookGroup = useMemo(() => {
    if (!activeFilm) return [];
    const sameBook = films.filter((f) => f.scriptureId === activeFilm.scriptureId);
    return sameBook.length > 0 ? sameBook : [activeFilm];
  }, [activeFilm, films]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Header />

      <main className="flex-1 pt-header pb-24 md:pb-16 px-4 max-w-7xl mx-auto w-full">
        {/* Hero */}
        <section className="text-center mb-10 pt-4">
          <div className="inline-flex p-3 rounded-2xl bg-primary/10 text-primary mb-3">
            <Film className="w-7 h-7" />
          </div>
          <h1 className="font-headline text-3xl md:text-5xl font-bold mb-3">
            AI Book Films
          </h1>
          <p className="text-muted-foreground text-sm md:text-base max-w-2xl mx-auto">
            Grasp timeless books across world spirituality and philosophy in 1–5 minute visual films, then jump straight into the complete book whenever you want to go deeper.
          </p>
        </section>

        {/* Controls */}
        <section className="mb-8 space-y-4">
          <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:max-w-md">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Vedas, Gita, Tao Te Ching, Stoicism..."
                className="pl-9 bg-card"
              />
            </div>

            {availableCountries.length > 1 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Globe className="w-4 h-4 text-primary" />
                <select
                  value={selectedCountry}
                  onChange={(e) => setSelectedCountry(e.target.value)}
                  className="h-9 rounded-md bg-card border border-border px-3 text-xs text-foreground"
                >
                  <option value="all">All Countries</option>
                  {availableCountries.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Language rollout priority: English -> Hindi -> Kannada */}
          <div className="flex flex-wrap gap-2 justify-center">
            {(['en', 'hi', 'kn'] as FilmLanguage[]).map((lang) => (
              <Button
                key={lang}
                size="sm"
                variant={selectedLang === lang ? 'default' : 'outline'}
                onClick={() => setSelectedLang(lang)}
                className="rounded-full text-xs gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                {FILM_LANGUAGE_LABELS[lang]}
              </Button>
            ))}
          </div>
        </section>

        {/* Grid */}
        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-72 rounded-2xl bg-card border border-border" />
            ))}
          </div>
        ) : filteredFilms.length === 0 ? (
          <Card className="p-12 text-center border-dashed border-border bg-card/50 space-y-3">
            <Film className="w-10 h-10 text-muted-foreground/50 mx-auto" />
            <h2 className="font-headline text-xl font-bold">
              {selectedLang === 'en'
                ? 'First AI short films coming soon'
                : `${FILM_LANGUAGE_LABELS[selectedLang]} films coming after English`}
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              English short films launch first, followed by Hindi and Kannada editions. In the meantime, explore the complete books library.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              {selectedLang !== 'en' && (
                <Button variant="outline" size="sm" onClick={() => setSelectedLang('en')}>
                  View English
                </Button>
              )}
              <Button asChild size="sm">
                <Link href="/scriptures">
                  <BookOpen className="w-4 h-4 mr-1.5" /> Browse Books
                </Link>
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredFilms.map((film) => {
              const thumb = getFilmThumbnail(film);
              const readLabel = formatReadMinutes(film.estimatedReadMinutes);
              return (
                <button
                  key={film.id}
                  type="button"
                  onClick={() => setActiveFilm(film)}
                  className="text-left group focus:outline-none h-full"
                >
                  <Card className="h-full overflow-hidden bg-card border border-border hover:border-primary/60 transition-colors flex flex-col">
                    <div className="relative h-48 bg-muted overflow-hidden">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={film.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/15 to-amber-900/20">
                          <Film className="w-12 h-12 text-primary/70" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/30 group-hover:bg-black/45 transition-colors flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>
                      <Badge className="absolute bottom-3 right-3 bg-black/80 text-white text-[11px] font-mono gap-1">
                        <Clock className="w-3 h-3" /> {formatDuration(film.durationSeconds)}
                      </Badge>
                      {film.originCountry && (
                        <span className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-background/90 border border-border text-[11px] font-medium">
                          {film.originCountry}
                        </span>
                      )}
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        {film.scriptureTitle && (
                          <p className="text-xs font-medium text-primary">{film.scriptureTitle}</p>
                        )}
                        <h2 className="font-headline text-lg font-bold text-foreground line-clamp-2 group-hover:text-primary transition-colors">
                          {film.title}
                        </h2>
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {film.synopsis}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{readLabel ? `Saves ~${readLabel}` : FILM_LANGUAGE_LABELS[film.language]}</span>
                        <span className="text-primary font-semibold flex items-center gap-1">
                          Watch Now <Play className="w-3 h-3 fill-current" />
                        </span>
                      </div>
                    </div>
                  </Card>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {/* Theater Modal */}
      {activeFilm && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveFilm(null)}
        >
          <div
            className="bg-background border border-border rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-2xl p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="min-w-0">
                <p className="text-xs text-primary font-semibold">{activeFilm.scriptureTitle || 'MALOLA AI Film'}</p>
                <h2 className="font-headline text-xl font-bold truncate">{activeFilm.title}</h2>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setActiveFilm(null)} aria-label="Close player">
                <X className="w-5 h-5" />
              </Button>
            </div>

            <ScriptureFilmPlayer
              films={activeBookGroup}
              bookHref={getScriptureHref(activeFilm.scriptureId)}
            />
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
