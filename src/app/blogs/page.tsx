'use client';

import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import Link from 'next/link';
import { Calendar, ArrowRight, Search, BookOpen } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { getBlogs } from '@/lib/blogs/actions';
import { BlogPost } from '@/lib/admin/blog-actions';
import { formatDisplayDate } from '@/lib/utils';
import { getBlogHref } from '@/lib/navigation/routes';

const defaultCategories = ['All', 'Philosophy', 'Wellness', 'Spiritual Growth', 'Ayurveda', 'Culture', 'History'];

export default function BlogsPage() {
  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    async function loadBlogs() {
      try {
        const data = await getBlogs();
        setBlogs(data);
      } catch (error) {
        console.error('Failed to load blogs:', error);
      } finally {
        setIsLoading(false);
      }
    }
    loadBlogs();
  }, []);

  const categories = useMemo(() => {
    const tagSet = new Set(defaultCategories);
    blogs.forEach((b) => (b.tags || []).forEach((t) => tagSet.add(t)));
    return Array.from(tagSet);
  }, [blogs]);

  const filteredBlogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return blogs.filter((blog) => {
      const matchesCat =
        selectedCategory === 'All' || (blog.tags || []).includes(selectedCategory);
      const matchesSearch =
        !q ||
        blog.title.toLowerCase().includes(q) ||
        (blog.excerpt || '').toLowerCase().includes(q) ||
        (blog.author || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [blogs, selectedCategory, searchQuery]);

  const featuredPost = filteredBlogs.length > 0 ? filteredBlogs[0] : null;
  const recentPosts = filteredBlogs.length > 1 ? filteredBlogs.slice(1) : [];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />

      <main className="flex-1 pt-header pb-24 md:pb-12">
        {/* Hero Section */}
        <section className="py-12 md:py-16 px-4">
          <div className="container mx-auto">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <h1 className="text-3xl md:text-5xl font-bold font-headline mb-3">
                Wisdom &amp; Insights
              </h1>
              <p className="text-muted-foreground text-base md:text-lg mb-6">
                Essays, commentary, and reflections on classical texts and daily life.
              </p>
              <div className="relative max-w-md mx-auto">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search articles, authors, or topics..."
                  className="pl-10 bg-card border-border rounded-full"
                />
              </div>
            </div>

            {/* Categories */}
            <div className="flex flex-wrap gap-2 justify-center mb-10">
              {categories.map((cat) => (
                <Button
                  key={cat}
                  variant={selectedCategory === cat ? 'default' : 'outline'}
                  size="sm"
                  className="rounded-full"
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </Button>
              ))}
            </div>

            {/* Featured Post */}
            {isLoading ? (
              <div className="h-72 rounded-2xl bg-card border border-border" />
            ) : featuredPost ? (
              <Card className="overflow-hidden border border-border/50 bg-card/60 shadow-lg hover:shadow-xl transition-shadow">
                <div className="grid md:grid-cols-2 gap-0">
                  <div className="h-64 md:h-auto min-h-[260px] bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center relative">
                    {featuredPost.coverImage ? (
                      <img
                        src={featuredPost.coverImage}
                        alt={featuredPost.title}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <BookOpen className="w-16 h-16 text-primary/40" />
                    )}
                  </div>
                  <div className="p-8 md:p-12 flex flex-col justify-center">
                    <div className="flex items-center gap-2 mb-4">
                      {featuredPost.tags?.[0] && (
                        <Badge variant="secondary" className="bg-primary/20 text-primary">
                          {featuredPost.tags[0]}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> {formatDisplayDate(featuredPost.createdAt)}
                      </span>
                    </div>
                    <h2 className="text-3xl font-bold font-headline mb-4 hover:text-primary transition-colors">
                      <Link href={getBlogHref(featuredPost.slug || featuredPost.id)}>
                        {featuredPost.title}
                      </Link>
                    </h2>
                    <p className="text-muted-foreground mb-6 line-clamp-3">
                      {featuredPost.excerpt}
                    </p>
                    <div className="flex items-center justify-between mt-auto">
                      <div className="text-sm font-medium">By {featuredPost.author}</div>
                      <Button asChild variant="ghost" className="group">
                        <Link href={getBlogHref(featuredPost.slug || featuredPost.id)}>
                          Read Article{' '}
                          <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            ) : (
              <div className="text-center py-14 rounded-xl border border-border/40 bg-card/30 text-muted-foreground">
                No published articles match your filter yet.
              </div>
            )}
          </div>
        </section>

        {/* Remaining Filtered Posts */}
        {recentPosts.length > 0 && (
          <section className="py-12 px-4 bg-muted/30">
            <div className="container mx-auto">
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                {recentPosts.map((post) => (
                  <Card
                    key={post.id}
                    className="flex flex-col hover:border-primary/50 transition-colors bg-card"
                  >
                    <CardHeader>
                      <div className="flex items-center justify-between mb-2">
                        <Badge variant="outline">{post.tags?.[0] || 'Insight'}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatDisplayDate(post.createdAt)}
                        </span>
                      </div>
                      <CardTitle className="font-headline text-xl line-clamp-2">
                        <Link
                          href={getBlogHref(post.slug || post.id)}
                          className="hover:text-primary transition-colors"
                        >
                          {post.title}
                        </Link>
                      </CardTitle>
                      <CardDescription className="line-clamp-2">
                        {post.excerpt}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="mt-auto pt-0">
                      <div className="flex items-center justify-between text-sm text-muted-foreground pt-4 border-t border-border/50">
                        <span>{post.author}</span>
                        <Link
                          href={getBlogHref(post.slug || post.id)}
                          className="flex items-center gap-1 hover:text-primary transition-colors"
                        >
                          Read <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
