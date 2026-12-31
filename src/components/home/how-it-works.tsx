'use client';

import { UserPlus, Compass, BookOpen } from 'lucide-react';

const STEPS = [
  {
    icon: UserPlus,
    title: 'Create Your Profile',
    description:
      'Sign in with email or Google to keep your reading progress, saved notes, and personal dashboard synced.',
  },
  {
    icon: Compass,
    title: 'Explore World Traditions',
    description:
      'Filter timeless books and short AI films across India, China, Greece, Rome, Egypt, and beyond.',
  },
  {
    icon: BookOpen,
    title: 'Watch or Read',
    description:
      'Save hours with 3-minute AI book films or open the full PDF edition in a calm, distraction-free reader.',
  },
];

export function HowItWorks() {
  return (
    <section className="py-16 bg-card/40 border-t border-border/60">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="font-headline text-3xl font-bold text-foreground mb-2">
            How MALOLA Works
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto text-sm md:text-base">
            Designed for quiet study and consistent daily reflection
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto">
          {STEPS.map((step, index) => (
            <div
              key={step.title}
              className="p-6 rounded-2xl bg-card border border-border flex flex-col items-start"
            >
              <div className="flex items-center justify-between w-full mb-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <step.icon className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-muted-foreground">
                  Step {index + 1}
                </span>
              </div>
              <h3 className="font-headline text-lg font-bold text-foreground mb-2">
                {step.title}
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
