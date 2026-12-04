'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Book, BookOpen, ChevronRight, FileText, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { getScriptures } from '@/lib/scriptures/actions';
import { useAuth } from '@/contexts/auth-context';
import { incrementUserStat } from '@/lib/firebase/firestore';
import { Scripture } from '@/types/scripture';
import { KalacakraWheel3D } from '@/components/cosmic/kalacakra-wheel-3d';
import { YugaTimeline } from '@/components/cosmic/yuga-timeline';
import { EmotionSearch } from '@/components/scripture/EmotionSearch';

export default function ScripturesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [scriptures, setScriptures] = useState<Scripture[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filter State — defaults to 'all' so every Available & Added Book opens immediately
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEra, setSelectedEra] = useState<string>('all');
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadAvailableBooks() {
      try {
        const data = await getScriptures({ availableOnly: true });
        setScriptures(data);
      } catch (error) {
        console.error('Failed to load available books:', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadAvailableBooks();
  }, []);

  const handleOpenBook = (scripture: Scripture) => {
    if (user) {
      incrementUserStat(user.uid, 'scripturesRead');
    }
    router.push(`/scriptures/${encodeURIComponent(scripture.id)}`);
  };

  const handleEraSelect = (eraId: string) => {
    setSelectedEra(eraId);
    setTimeout(() => {
      if (gridRef.current) {
        gridRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 200);
  };

  const filteredScriptures = scriptures.filter((scripture) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      scripture.title?.en?.toLowerCase().includes(q) ||
      scripture.author?.toLowerCase().includes(q) ||
      scripture.tradition?.toLowerCase().includes(q) ||
      (scripture as any).category?.toLowerCase().includes(q);
    const scriptureEraStr = scripture.yuga?.toLowerCase() || '';
    const matchesEra = selectedEra === 'all' || scriptureEraStr.includes(selectedEra);
    return matchesSearch && matchesEra;
  });

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <main className="flex-1 p-4 md:p-8 lg:p-10 relative overflow-y-auto overflow-x-hidden">
        <div className="absolute top-0 left-0 w-full h-96 bg-gradient-to-b from-primary/10 to-transparent pointer-events-none z-0" />

        <div className="relative z-10 w-full max-w-7xl mx-auto space-y-14">
          {/* ── Available & Added Books Shelf ── */}
          <section ref={gridRef} className="pt-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h1 className="text-3xl md:text-5xl font-headline font-bold text-foreground mb-2">
                  Sacred Books Library
                </h1>
                <p className="text-muted-foreground text-base md:text-lg font-body">
                  Select any available book below to read it in open-book format.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                <div className="relative sm:w-64">
                  <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search available books..."
                    className="pl-9 bg-card/60 border-border/50"
                  />
                </div>
                {selectedEra !== 'all' && (
                  <Button variant="outline" size="sm" onClick={() => setSelectedEra('all')}>
                    Show All Books
                  </Button>
                )}
              </div>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-80 rounded-xl bg-muted animate-pulse" />
                ))}
              </div>
            ) : (
              <motion.div layout className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <AnimatePresence mode="popLayout">
                  {filteredScriptures.map((scripture) => {
                    const pdfCount = scripture.pdfCount || 0;
                    const hasPdf = pdfCount > 0;
                    return (
                      <motion.div
                        key={scripture.id}
                        layout
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.25 }}
                      >
                        <div
                          onClick={() => handleOpenBook(scripture)}
                          className="cursor-pointer h-full group"
                        >
                          <Card className="h-full bg-card/60 backdrop-blur-sm border-border/60 hover:border-primary/60 transition-all duration-300 overflow-hidden relative shadow-lg hover:shadow-primary/10 flex flex-col">
                            {/* Book Cover */}
                            <div className="h-52 overflow-hidden relative bg-gradient-to-br from-amber-950/30 to-primary/20">
                              <div className="absolute inset-0 bg-gradient-to-t from-card via-transparent to-transparent z-10" />
                              <img
                                src={
                                  scripture.coverImage ||
                                  'https://images.unsplash.com/photo-1605806616949-1e87b487bc2a?q=80&w=1000&auto=format&fit=crop'
                                }
                                alt={scripture.title.en}
                                className="w-full h-full object-cover transform group-hover:scale-105 transition-transform duration-500"
                              />
                              <div className="absolute top-3 left-3 z-20 flex gap-2">
                                {hasPdf && (
                                  <Badge className="bg-amber-500/90 text-black font-semibold">
                                    <FileText className="w-3 h-3 mr-1" />
                                    Book PDF
                                  </Badge>
                                )}
                              </div>
                              <div className="absolute top-3 right-3 z-20">
                                <span className="px-3 py-1 rounded-full bg-background/85 backdrop-blur-md border border-border/50 text-xs font-medium text-primary shadow-xl">
                                  {(scripture as any).category || scripture.tradition}
                                </span>
                              </div>
                            </div>

                            {/* Book Details */}
                            <div className="p-6 flex-1 flex flex-col justify-between">
                              <div>
                                <h3 className="text-xl font-headline font-bold text-foreground mb-1 group-hover:text-primary transition-colors line-clamp-1">
                                  {scripture.title.en}
                                </h3>
                                {scripture.title.sa && (
                                  <p className="text-sm text-primary/80 font-medium mb-2 font-headline">
                                    {scripture.title.sa}
                                  </p>
                                )}
                                {scripture.author && (
                                  <p className="text-xs text-muted-foreground mb-3">
                                    By {scripture.author}
                                  </p>
                                )}
                                <p className="text-sm text-muted-foreground line-clamp-3 mb-5 font-body">
                                  {scripture.description?.en || 'Open this sacred book to start reading.'}
                                </p>
                              </div>

                              <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border/50 pt-4 font-body">
                                <span className="flex items-center gap-1.5">
                                  {hasPdf ? (
                                    <>
                                      <FileText className="w-3.5 h-3.5 text-amber-500" />
                                      <span>{pdfCount} PDF Volume{pdfCount === 1 ? '' : 's'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <BookOpen className="w-3.5 h-3.5 text-accent" />
                                      <span>{scripture.verses || 0} Verses</span>
                                    </>
                                  )}
                                </span>
                                <span className="group-hover:translate-x-1 transition-transform duration-300 text-primary flex items-center gap-1 font-semibold">
                                  Open Book <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                              </div>
                            </div>
                          </Card>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </motion.div>
            )}

            {!isLoading && filteredScriptures.length === 0 && (
              <div className="text-center py-16 bg-muted/20 rounded-xl border border-border/50">
                <Book className="w-12 h-12 text-muted-foreground/40 mx-auto mb-4" />
                <h3 className="text-xl font-medium text-foreground mb-2">No available books match your filter</h3>
                <p className="text-muted-foreground">
                  {searchQuery || selectedEra !== 'all'
                    ? 'Try clearing your search or selecting Show All Books.'
                    : 'Books uploaded by the admin will appear here.'}
                </p>
                {(searchQuery || selectedEra !== 'all') && (
                  <Button
                    variant="link"
                    className="text-primary mt-3"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedEra('all');
                    }}
                  >
                    Show All Available Books
                  </Button>
                )}
              </div>
            )}
          </section>

          {/* ── Emotion-Based AI Search ── */}
          <section className="pt-4">
            <EmotionSearch />
          </section>

          {/* ── Cosmic Wheel & Yuga Filter ── */}
          <section className="pt-4 pb-8 border-t border-border/40">
            <div className="text-center mb-8 pt-6">
              <h2 className="text-2xl md:text-3xl font-bold font-headline">Explore by Cosmic Age (Yuga)</h2>
              <p className="text-muted-foreground mt-2 text-sm">
                Filter the available books above by selecting an era on the wheel or timeline.
              </p>
            </div>
            <div className="w-full flex justify-center my-8">
              <KalacakraWheel3D activeEra={selectedEra} onSelectEra={handleEraSelect} />
            </div>
            <YugaTimeline selectedEra={selectedEra} onSelectEra={handleEraSelect} />
          </section>
        </div>
      </main>
    </div>
  );
}
