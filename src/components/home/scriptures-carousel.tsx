'use client';

import { useEffect, useState, useRef } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Book, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { getScriptures } from '@/lib/scriptures/actions';
import { Scripture } from '@/types/scripture';
import { getScriptureHref } from '@/lib/navigation/routes';
import { ScriptureCover } from '@/components/scripture/scripture-cover';

export function ScripturesCarousel() {
  const [scriptures, setScriptures] = useState<Scripture[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const data = await getScriptures({ availableOnly: true });
        if (!cancelled) {
          setScriptures(data.slice(0, 8));
        }
      } catch (error) {
        console.error('Failed to load scriptures:', error);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  if (isLoading) {
    return (
      <section className="py-12 md:py-16 border-t border-border/60">
        <div className="container mx-auto px-4">
          <div className="h-7 w-48 rounded-md bg-muted mb-6" />
          <div className="flex gap-4 overflow-hidden">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="w-[74vw] sm:w-64 h-72 flex-shrink-0 rounded-2xl bg-card border border-border"
              />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (scriptures.length === 0) return null;

  return (
    <section className="py-12 md:py-16 border-t border-border/60 overflow-hidden">
      <div className="container mx-auto px-4">
        <div className="flex items-end justify-between mb-6 md:mb-8">
          <div>
            <h2 className="font-headline text-2xl md:text-3xl font-bold text-foreground mb-1">
              Featured Scriptures
            </h2>
            <p className="text-sm text-muted-foreground">
              Open any edition in the interactive book reader
            </p>
          </div>

          <div className="hidden md:flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Scroll left"
              onClick={() => scroll('left')}
              className="rounded-full"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Scroll right"
              onClick={() => scroll('right')}
              className="rounded-full"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {scriptures.map((scripture) => (
            <div key={scripture.id} className="flex-shrink-0 snap-start">
              <Link href={getScriptureHref(scripture.id)}>
                <Card className="w-[74vw] sm:w-64 h-72 overflow-hidden border border-border bg-card hover:border-primary/60 transition-colors group cursor-pointer flex flex-col">
                  <div className="h-36 overflow-hidden relative bg-muted">
                    <ScriptureCover
                      src={scripture.coverImage}
                      alt={scripture.title.en}
                      tradition={scripture.tradition}
                      imgClassName="group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-background/90 border border-border text-[11px] font-medium text-foreground">
                      {scripture.tradition}
                    </span>
                  </div>

                  <div className="p-4 flex flex-col flex-1 justify-between">
                    <div>
                      <h3 className="font-headline text-base font-bold text-foreground mb-0.5 line-clamp-1 group-hover:text-primary transition-colors">
                        {scripture.title.en}
                      </h3>
                      {scripture.title.sa && (
                        <p className="text-xs text-primary/80 font-headline line-clamp-1 mb-1.5">
                          {scripture.title.sa}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {scripture.description?.en || 'Open book to read'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 mt-2 text-xs text-primary font-medium">
                      <Book className="w-3.5 h-3.5" />
                      <span>
                        {scripture.totalChapters
                          ? `${scripture.totalChapters} Chapters`
                          : 'Read Book'}
                      </span>
                    </div>
                  </div>
                </Card>
              </Link>
            </div>
          ))}

          <div className="flex-shrink-0 snap-start">
            <Link href="/scriptures">
              <Card className="w-[74vw] sm:w-64 h-72 flex flex-col items-center justify-center border border-border bg-card hover:border-primary/60 transition-colors cursor-pointer p-6 text-center">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-3">
                  <ArrowRight className="w-5 h-5 text-primary" />
                </div>
                <span className="font-headline text-base font-bold text-foreground">
                  Browse Full Library
                </span>
                <p className="text-xs text-muted-foreground mt-1">
                  All scriptures &amp; PDF editions
                </p>
              </Card>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
