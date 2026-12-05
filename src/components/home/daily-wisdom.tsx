'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Flame } from 'lucide-react';
import { getWisdomByDate, getAllWisdomEntries, WisdomEntry } from '@/lib/admin/wisdom-actions';
import { cn } from '@/lib/utils';

const DEFAULT_QUOTE = {
  quote:
    'You have a right to perform your prescribed duty, but you are not entitled to the fruits of action. Never consider yourself the cause of the results of your activities, and never be attached to not doing your duty.',
  author: 'Lord Krishna',
  source: 'Bhagavad Gita 2.47',
  sadhana:
    'Reflect on one action today that you will perform with total dedication, offering the outcome without attachment.',
};

export function DailyWisdom() {
  const [wisdom, setWisdom] = useState<WisdomEntry | null>(null);
  const [sadhanaCompleted, setSadhanaCompleted] = useState(false);

  useEffect(() => {
    const todayStr = new Date().toISOString().split('T')[0];

    try {
      const saved = window.localStorage.getItem(`malola_sadhana_${todayStr}`);
      if (saved === '1') setSadhanaCompleted(true);
    } catch {
      // ignore storage errors
    }

    let cancelled = false;
    async function load() {
      try {
        let entry = await getWisdomByDate(todayStr);
        if (!entry) {
          const all = await getAllWisdomEntries();
          if (all.length > 0) entry = all[0];
        }
        if (!cancelled && entry) {
          setWisdom(entry);
        }
      } catch {
        // fallback cleanly to DEFAULT_QUOTE
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleSadhana = () => {
    const next = !sadhanaCompleted;
    setSadhanaCompleted(next);
    const todayStr = new Date().toISOString().split('T')[0];
    try {
      window.localStorage.setItem(`malola_sadhana_${todayStr}`, next ? '1' : '0');
    } catch {
      // ignore
    }
  };

  const displayQuote = wisdom || DEFAULT_QUOTE;

  return (
    <section className="py-12 md:py-16 border-t border-border/60">
      <div className="container mx-auto px-4">
        <div className="max-w-3xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary mb-3 text-center">
            Daily Verse &amp; Contemplation
          </p>

          <blockquote className="font-headline text-lg sm:text-xl md:text-2xl text-foreground leading-relaxed text-center mb-4">
            &ldquo;{displayQuote.quote}&rdquo;
          </blockquote>

          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mb-7">
            <span className="font-semibold text-foreground">
              {displayQuote.author || 'Traditional Text'}
            </span>
            {displayQuote.source && (
              <>
                <span aria-hidden="true">·</span>
                <span>{displayQuote.source}</span>
              </>
            )}
          </div>

          {displayQuote.sadhana && (
            <div className="p-5 sm:p-6 rounded-2xl bg-card border border-border shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                  <Flame className="w-4 h-4" />
                  <span>Daily Practice</span>
                </div>
                <button
                  type="button"
                  onClick={toggleSadhana}
                  className={cn(
                    'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-colors font-medium',
                    sadhanaCompleted
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                      : 'bg-muted/60 text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {sadhanaCompleted ? 'Completed today' : 'Mark complete'}
                </button>
              </div>
              <p className="text-sm text-foreground/90 leading-relaxed">
                {displayQuote.sadhana}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
