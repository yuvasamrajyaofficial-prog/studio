'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Book, BookOpen, ChevronRight, FileText, Film, Globe, Search } from 'lucide-react';
import { formatDuration, formatReadMinutes } from '@/lib/cloudflare/films';
import { useRouter } from 'next/navigation';
import { getScriptures } from '@/lib/scriptures/actions';
import { useAuth } from '@/contexts/auth-context';
import { incrementUserStat } from '@/lib/firebase/firestore';
import { getScriptureHref } from '@/lib/navigation/routes';
import { Scripture } from '@/types/scripture';
import { EmotionSearch } from '@/components/scripture/EmotionSearch';
import { ScriptureCover } from '@/components/scripture/scripture-cover';

const WORLD_REGION_CHIPS = [
  { id: 'all', label: 'All Traditions' },
  { id: 'India', label: 'India' },
  { id: 'China', label: 'China' },
  { id: 'Italy', label: 'Greece & Rome' },
  { id: 'Egypt', label: 'Egypt & Hermetic' },
  { id: 'United Kingdom', label: 'United Kingdom' },
  { id: 'United States', label: 'United States' },
];

export default function ScripturesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [scriptures, setScriptures] = useState<Scripture[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<'all' | 'film' | 'pdf'>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadAvailableBooks() {
      try {
        const data = await getScriptures({ availableOnly: true });
        if (!cancelled) setScriptures(data);
      } catch (error) {
        console.error('Failed to load available books:', error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    loadAvailableBooks();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleOpenBook = (scripture: Scripture) => {
    if (user) {
      incrementUserStat(user.uid, 'scripturesRead');
    }
    router.push(getScriptureHref(scripture.id));
  };

  const handleCountrySelect = (country: string) => {
    setSelectedCountry(country);
    setTimeout(() => {
      gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const availableCountries = Array.from(
    new Set(scriptures.map((s) => s.originCountry || 'India').filter(Boolean))
  ).sort();

  const filteredScriptures = scriptures.filter((scripture) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      scripture.title?.en?.toLowerCase().includes(q) ||
      scripture.author?.toLowerCase().includes(q) ||
      scripture.tradition?.toLowerCase().includes(q) ||
      (scripture.originCountry || '').toLowerCase().includes(q) ||
      (scripture as any).category?.toLowerCase().includes(q);
    const matchesCountry =
      selectedCountry === 'all' || (scripture.originCountry || 'India') === selectedCountry;
    const matchesFormat =
      selectedFormat === 'all' ||
      (selectedFormat === 'film' && (scripture.filmCount || 0) > 0) ||
      (selectedFormat === 'pdf' && (scripture.pdfCount || 0) > 0);
    return matchesSearch && matchesCountry && matchesFormat;
  });

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <main className="flex-1 p-4 md:p-8 lg:p-10 pb-24 md:pb-12 overflow-y-auto overflow-x-hidden">
        <div className="w-full max-w-7xl mx-auto space-y-12">
          <section ref={gridRef} className="pt-2">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
              <div>
                <h1 className="text-2xl sm:text-3xl md:text-4xl font-headline font-bold text-foreground mb-1.5">
                  Global Wisdom Library
                </h1>
                <p className="text-muted-foreground text-sm md:text-base">
                  Timeless spirituality, philosophy, and classical texts from traditions worldwide.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
                <div className="relative sm:w-64">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search title, author, tradition..."
                    className="pl-9 h-10 bg-card"
                  />
                </div>
                {(selectedCountry !== 'all' || selectedFormat !== 'all') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedCountry('all');
                      setSelectedFormat('all');
                    }}
                  >
                    Show All
                  </Button>
                )}
              </div>
            </div>

            {/* Format & Country Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: 'All Books', icon: BookOpen },
                  { id: 'film', label: 'Has AI Film', icon: Film },
                  { id: 'pdf', label: 'PDF Books', icon: FileText },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <Button
                      key={tab.id}
                      type="button"
                      size="sm"
                      variant={selectedFormat === tab.id ? 'default' : 'outline'}
                      onClick={() => setSelectedFormat(tab.id as 'all' | 'film' | 'pdf')}
                      className="h-8 text-xs gap-1.5 rounded-full"
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </Button>
                  );
                })}
              </div>

              {availableCountries.length > 1 && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Globe className="w-3.5 h-3.5 text-primary" />
                  <select
                    value={selectedCountry}
                    onChange={(e) => setSelectedCountry(e.target.value)}
                    className="h-8 rounded-full bg-card border border-border px-3 text-xs text-foreground"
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

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-72 rounded-2xl bg-card border border-border"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredScriptures.map((scripture) => {
                  const pdfCount = scripture.pdfCount || 0;
                  const hasPdf = pdfCount > 0;
                  const filmCount = scripture.filmCount || 0;
                  const hasFilm = filmCount > 0;
                  const readLabel = formatReadMinutes(scripture.estimatedReadMinutes);
                  return (
                    <button
                      key={scripture.id}
                      type="button"
                      onClick={() => handleOpenBook(scripture)}
                      className="text-left h-full group focus:outline-none"
                    >
                      <Card className="h-full bg-card border border-border hover:border-primary/60 transition-colors overflow-hidden flex flex-col">
                        <div className="h-44 overflow-hidden relative bg-muted">
                          <ScriptureCover
                            src={scripture.coverImage}
                            alt={scripture.title.en}
                            tradition={(scripture as any).category || scripture.tradition}
                            imgClassName="group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                            {hasFilm && (
                              <Badge className="bg-amber-600 text-white font-semibold gap-1">
                                <Film className="w-3 h-3" />
                                {formatDuration(scripture.filmDurationSeconds)} Film
                              </Badge>
                            )}
                            {hasPdf && (
                              <Badge className="bg-primary text-primary-foreground font-semibold">
                                <FileText className="w-3 h-3 mr-1" />
                                PDF
                              </Badge>
                            )}
                          </div>
                          <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-background/90 border border-border text-xs font-medium text-foreground">
                            {scripture.originCountry && scripture.originCountry !== 'India'
                              ? scripture.originCountry
                              : (scripture as any).category || scripture.tradition}
                          </span>
                        </div>

                        <div className="p-5 flex-1 flex flex-col justify-between">
                          <div>
                            <h2 className="text-lg font-headline font-bold text-foreground mb-1 group-hover:text-primary transition-colors line-clamp-1">
                              {scripture.title.en}
                            </h2>
                            {scripture.title.sa && (
                              <p className="text-xs text-primary/80 font-medium mb-1.5 font-headline line-clamp-1">
                                {scripture.title.sa}
                              </p>
                            )}
                            {(scripture.author || readLabel) && (
                              <p className="text-xs text-muted-foreground mb-2">
                                {scripture.author ? `By ${scripture.author}` : ''}
                                {scripture.author && readLabel ? ' • ' : ''}
                                {readLabel}
                              </p>
                            )}
                            <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                              {scripture.description?.en || 'Open volume to begin reading.'}
                            </p>
                            {scripture.sourceLicense && (
                              <p className="text-[11px] text-muted-foreground/85 mb-3 truncate">
                                Source: {scripture.sourceLicense}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border/60 pt-3">
                            <span className="flex items-center gap-1.5">
                              {hasFilm ? (
                                <>
                                  <Film className="w-3.5 h-3.5 text-amber-500" />
                                  <span>
                                    {filmCount} {filmCount === 1 ? 'AI Film' : 'AI Films'}
                                  </span>
                                </>
                              ) : hasPdf ? (
                                <>
                                  <FileText className="w-3.5 h-3.5 text-primary" />
                                  <span>
                                    {pdfCount} PDF {pdfCount === 1 ? 'Volume' : 'Volumes'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <BookOpen className="w-3.5 h-3.5 text-primary" />
                                  <span>{scripture.verses || 0} Verses</span>
                                </>
                              )}
                            </span>
                            <span className="text-primary flex items-center gap-1 font-semibold">
                              {hasFilm ? 'Watch / Read' : 'Open Book'} <ChevronRight className="w-3.5 h-3.5" />
                            </span>
                          </div>
                        </div>
                      </Card>
                    </button>
                  );
                })}
              </div>
            )}

            {!isLoading && filteredScriptures.length === 0 && (
              <div className="text-center py-14 bg-card rounded-2xl border border-border">
                <Book className="w-10 h-10 text-muted-foreground/50 mx-auto mb-3" />
                <h2 className="text-lg font-semibold text-foreground mb-1">
                  No books match your filter
                </h2>
                <p className="text-sm text-muted-foreground">
                  {searchQuery || selectedCountry !== 'all' || selectedFormat !== 'all'
                    ? 'Try clearing your search or showing all books.'
                    : 'Books published in the admin library will appear here.'}
                </p>
                {(searchQuery || selectedCountry !== 'all' || selectedFormat !== 'all') && (
                  <Button
                    variant="link"
                    className="text-primary mt-2"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCountry('all');
                      setSelectedFormat('all');
                    }}
                  >
                    Show All Books
                  </Button>
                )}
              </div>
            )}
          </section>

          <section className="pt-2">
            <EmotionSearch />
          </section>

          <section className="pt-6 pb-4 border-t border-border/60">
            <div className="text-center mb-6">
              <h2 className="text-xl md:text-2xl font-bold font-headline">
                Explore Across World Traditions
              </h2>
              <p className="text-muted-foreground mt-1 text-sm">
                Filter timeless books by region — no single dogma, open to every curious mind.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {WORLD_REGION_CHIPS.map((chip) => {
                const active = selectedCountry === chip.id;
                return (
                  <Button
                    key={chip.id}
                    type="button"
                    size="sm"
                    variant={active ? 'default' : 'outline'}
                    onClick={() => handleCountrySelect(chip.id)}
                    className="rounded-full"
                  >
                    <Globe className="w-3.5 h-3.5 mr-1.5" />
                    {chip.label}
                  </Button>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
