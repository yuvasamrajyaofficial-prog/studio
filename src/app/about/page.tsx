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
      subtitle="Bridging Ancient Wisdom with Modern Intelligence"
    >
      <div className="max-w-4xl mx-auto space-y-8 text-muted-foreground leading-relaxed p-6">
        {stats && (
          <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-card/50 p-5 rounded-2xl border border-border/50 text-center">
              <BookOpen className="w-5 h-5 text-primary mx-auto mb-2" />
              <div className="text-2xl font-bold text-foreground">{stats.publishedBooks}</div>
              <div className="text-xs">Scripture Volumes</div>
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
              <div className="text-xs">Registered Seekers</div>
            </div>
          </section>
        )}

        <section className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-primary mb-4">Our Mission</h2>
          <p>
            The Malola Project is a dedicated initiative to preserve, digitize, and share timeless spiritual texts and contemplative practices using accessible edge-native technology. We aim to keep sacred manuscripts, verses, and commentary readable in an authentic book format for seekers everywhere.
          </p>
        </section>

        <section className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-accent mb-4">Technology Meets Tradition</h2>
          <p>
            Powered by real-time astronomical Panchang ephemeris, a fast digital book library, and optional bring-your-own-key study guidance, Malola empowers students and scholars alike without lock-in.
          </p>
        </section>

        <section className="bg-card p-6 sm:p-8 rounded-2xl border border-border">
          <h2 className="text-2xl font-bold text-primary mb-4">The Name &quot;Malola&quot;</h2>
          <p className="mb-6">
            &quot;Malola&quot; is a sacred name signifying the union of strength and compassionate grace (Ma-Lola). It serves as our humble dedication toward thoughtful inquiry and inner clarity.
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
