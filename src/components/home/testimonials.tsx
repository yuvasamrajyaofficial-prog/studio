'use client';

import { Card } from '@/components/ui/card';

const READER_NOTES = [
  {
    quote:
      'Reading chapter by chapter alongside clear commentary makes the Gita practical for everyday work.',
    author: 'Ananya S.',
    role: 'Daily Reader',
  },
  {
    quote:
      'Clean typography and fast chapter switching make it effortless to return for ten minutes each morning.',
    author: 'Rajesh K.',
    role: 'Philosophy Student',
  },
  {
    quote:
      'Having both Sanskrit texts and curated essays in one calm interface removes all the usual clutter.',
    author: 'Priya M.',
    role: 'Practitioner',
  },
];

export function Testimonials() {
  return (
    <section className="py-16 bg-card/40 border-t border-border/60">
      <div className="container mx-auto px-4">
        <div className="text-center mb-10">
          <h2 className="font-headline text-3xl font-bold text-foreground mb-2">
            From the Community
          </h2>
          <p className="text-sm md:text-base text-muted-foreground">
            Reflections from students and daily readers
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {READER_NOTES.map((item) => (
            <Card key={item.author} className="p-6 h-full bg-card border border-border flex flex-col justify-between">
              <p className="text-sm text-foreground/90 mb-5 leading-relaxed">
                &ldquo;{item.quote}&rdquo;
              </p>
              <div className="flex items-center gap-3 pt-2 border-t border-border/60">
                <div className="w-9 h-9 rounded-full bg-primary/15 text-primary flex items-center justify-center text-sm font-semibold">
                  {item.author[0]}
                </div>
                <div>
                  <div className="text-sm font-semibold text-foreground">{item.author}</div>
                  <div className="text-xs text-muted-foreground">{item.role}</div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
