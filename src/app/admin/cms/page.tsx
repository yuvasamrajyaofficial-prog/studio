'use client';

import React, { useEffect, useState } from 'react';
import {
  FileText,
  BookOpen,
  Sparkles,
  Clock,
  ChevronRight,
  Loader2,
  Users,
  MessageSquare,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import Link from 'next/link';
import { getAdminOverview, type AdminOverviewData } from '@/lib/cloudflare/admin-metrics';

export default function CMSOverview() {
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdminOverview()
      .then(setOverview)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const counts = overview?.counts;
  const sections = [
    {
      title: 'Scriptures & Books',
      description: 'Manage sacred texts, chapters, verses, and PDF volumes.',
      icon: BookOpen,
      href: '/admin/cms/scriptures',
      count: counts ? `${counts.scriptures} Books (${counts.pdfBooks} PDFs)` : '—',
      color: 'text-purple-500',
      bg: 'bg-purple-500/10',
    },
    {
      title: 'Blogs & Articles',
      description: 'Write, edit, and publish spiritual insights.',
      icon: FileText,
      href: '/admin/cms/blogs',
      count: counts ? `${counts.blogs} Articles` : '—',
      color: 'text-blue-500',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Daily Wisdom',
      description: 'Schedule quotes, sources, and daily sadhanas.',
      icon: Sparkles,
      href: '/admin/cms/wisdom',
      count: counts ? `${counts.wisdomEntries} Quotes` : '—',
      color: 'text-amber-500',
      bg: 'bg-amber-500/10',
    },
  ];

  const recentContent = (overview?.activity || []).filter((a) => a.type !== 'user');

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Content Management</h2>
          <p className="text-muted-foreground">Live Cloudflare D1 inventory across scriptures, blogs, and wisdom.</p>
        </div>
        {loading && <Loader2 className="w-5 h-5 animate-spin text-primary" />}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {sections.map((section) => (
          <Link key={section.title} href={section.href}>
            <Card className="bg-card/50 border-border/50 text-foreground hover:bg-muted/20 transition-colors cursor-pointer h-full">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {section.title}
                </CardTitle>
                <div className={`p-2 rounded-lg ${section.bg} ${section.color}`}>
                  <section.icon className="w-4 h-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold mb-1">{section.count}</div>
                <p className="text-xs text-muted-foreground">{section.description}</p>
                <div className="mt-4 flex items-center text-xs text-primary font-medium">
                  Manage Section
                  <ChevronRight className="w-3 h-3 ml-1" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="bg-card/50 border-border/50 text-foreground">
        <CardHeader>
          <CardTitle>Recent Content & Media Activity</CardTitle>
        </CardHeader>
        <CardContent>
          {recentContent.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              <Clock className="w-8 h-8 mx-auto mb-3 opacity-20" />
              <p>No recent content updates logged yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentContent.map((item) => (
                <div key={item.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/20">
                  {item.type === 'post' ? (
                    <MessageSquare className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : item.type === 'media' ? (
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                  ) : (
                    <Users className="w-4 h-4 text-blue-400 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                  </div>
                  <span className="text-xs font-mono text-muted-foreground">
                    {new Date(item.timestamp).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
