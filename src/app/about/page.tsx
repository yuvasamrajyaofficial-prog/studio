'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CosmicLayout } from '@/components/cosmic/cosmic-layout';
import { Button } from '@/components/ui/button';
import { BookOpen, Sparkles, Users, FileText, ArrowRight } from 'lucide-react';
import { getPublicStats, type PublicStatsData } from '@/lib/cloudflare/admin-metrics';

export default function AboutPage() {
  const [stats, setStats] = useState<PublicStatsData | null>(null);

  useEffect(() => {
    getPublicStats().then(setStats).catch(() => {});
  }, []);

  return (
    <CosmicLayout
      title="About Malola"
      subtitle="Universal Wisdom, Timeless Books & Short AI Films"
    >
      <div className="max-w-4xl mx-auto space-y-8 text-muted-foreground leading-relaxed p-6">
        {stats && (
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-card/50 p-5 rounded-2xl border border-border/50 text-center">
              <BookOpen className="w-5 h-5 text-primary mx-auto mb-2" />
              <div className="text-2xl font-bold text-foreground">{stats.publishedBooks}</div>
              <div className="text-xs">Global Books</div>
            </div>
            <div className="bg-card/50 p-5 rounded-2xl border border-border/50 text-center">
              <FileText className="w-5 h-5 text-amber-400 mx-auto mb-2" />
              <div className="text-2xl font-bold text-foreground">{stats.pdfBooks}</div>
              <div className="text-xs">Book PDFs</div>
            </div>
            <div className="bg-card/50 p-5 rounded-2xl border border-border/50 text-center">
              <Sparkles className="w-5 h-5 text-purple-400 mx-auto mb-2" />
              <div className="text-2xl font-bold text-foreground">{stats.publishedBlogs}</div>
              <div className="text-xs">Wisdom Articles</div>
            </div>
            <div className="bg-card/50 p-5 rounded-2xl border border-border/50 text-center">
              <Users className="w-5 h-5 text-green-400 mx-auto mb-2" />
              <div className="text-2xl font-bold text-foreground">{stats.seekers}</div>
              <div className="text-xs">Readers</div>
            </div>
          </section>
        )}

        <section className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-primary mb-4">Our Mission</h2>
          <p>
            MALOLA brings together timeless spirituality, philosophy, and classical wisdom from every culture around the world — free from any single dogma. Through clean digital books and short AI-powered films, anyone can learn life-changing ideas in minutes and dive deeper whenever they choose.
          </p>
        </section>

        <section className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-accent mb-4">All Traditions, One Calm Library</h2>
          <p>
            From Indian classics and Buddhist texts to Chinese strategy, Greek and Roman Stoicism, Egyptian Hermeticism, and modern mindfulness — every volume is clearly sourced, open-licensed or public domain, and paired with optional study guidance you control.
          </p>
        </section>

        <section className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-primary mb-4">Built for Curious Minds</h2>
          <p className="mb-6">
            Whether you prefer reading full public-domain books or watching a concise 3-minute AI film summary in English, Hindi, or Kannada, MALOLA is designed to turn timeless knowledge into everyday clarity.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/scriptures">
                Explore Library <ArrowRight className="w-4 h-4 ml-1.5" />
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/contact">Get in Touch</Link>
            </Button>
          </div>
        </section>
      </div>
    </CosmicLayout>
  );
}
