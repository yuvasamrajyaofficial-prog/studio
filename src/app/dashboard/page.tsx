'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/auth-context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  BookOpen,
  Clock,
  TrendingUp,
  Sparkles,
  Calendar,
  Award,
  ArrowRight,
  ShieldCheck,
  Flame,
  Compass,
  Bookmark,
  Trash2,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { SudharshanaChakraIcon } from '@/components/icons/sudharshana-chakra';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import {
  checkInSadhana,
  deleteBookmark,
  getAllReadingProgress,
  getBookmarks,
  getSadhanaSummary,
  type BookmarkItem,
  type ReadingProgressItem,
  type SadhanaSummary,
} from '@/lib/cloudflare/progress';
import { toast } from 'sonner';
import { getScriptureHref } from '@/lib/navigation/routes';

function getLast7Days() {
  const days: Array<{ iso: string; shortLabel: string; isToday: boolean }> = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    days.push({
      iso: d.toISOString().slice(0, 10),
      shortLabel: d.toLocaleDateString(undefined, { weekday: 'short' }),
      isToday: offset === 0,
    });
  }
  return days;
}

export default function DashboardPage() {
  const { user, userProfile, loading: authLoading, refreshProfile } = useAuth();
  const router = useRouter();

  const [readingProgress, setReadingProgress] = useState<ReadingProgressItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [sadhana, setSadhana] = useState<SadhanaSummary>({
    todayCompleted: false,
    currentStreak: 0,
    totalCompleted: 0,
    logs: [],
  });
  const [loadingData, setLoadingData] = useState(true);
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoadingData(true);
    Promise.all([getAllReadingProgress(), getSadhanaSummary(), getBookmarks()])
      .then(([progressList, sadhanaData, bookmarkList]) => {
        if (cancelled) return;
        setReadingProgress(progressList);
        setSadhana(sadhanaData);
        setBookmarks(bookmarkList);
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleCompleteSadhana = async () => {
    setCheckingIn(true);
    try {
      const res = await checkInSadhana({
        title: 'Daily Sadhana & Mindfulness',
        durationMinutes: 15,
      });
      if (res.alreadyCompleted) {
        toast.info("You already checked in for today's Sadhana");
      } else {
        toast.success(`Sadhana logged! +${res.karmaAwarded} Karma Points`);
      }
      const [nextSadhana] = await Promise.all([getSadhanaSummary(), refreshProfile()]);
      setSadhana(nextSadhana);
    } catch (error) {
      console.error('Sadhana check-in failed:', error);
      toast.error('Failed to record Sadhana');
    } finally {
      setCheckingIn(false);
    }
  };

  const handleDeleteBookmark = async (id: string) => {
    try {
      await deleteBookmark(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      toast.success('Bookmark removed');
    } catch {
      toast.error('Failed to remove bookmark');
    }
  };

  const weekDays = useMemo(() => getLast7Days(), []);
  const completedDates = useMemo(
    () => new Set(sadhana.logs.map((l) => l.logDate)),
    [sadhana.logs]
  );

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const versesRead = userProfile?.stats?.versesRead || 0;
  const timeSpent = userProfile?.stats?.totalReadingTime || userProfile?.stats?.timeSpent || 0;
  const currentStreak = Math.max(sadhana.currentStreak, userProfile?.stats?.currentStreak || 0);
  const totalSessions = Math.max(sadhana.totalCompleted, userProfile?.stats?.totalSessions || 0);
  const karmaPoints = userProfile?.karma ?? userProfile?.karmaMeter?.points ?? 0;

  const formatTime = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  const getSpiritualTier = (points: number) => {
    if (points >= 1000) return { title: 'Jnani (Wise One)', color: 'text-amber-400', bg: 'bg-amber-500/20', border: 'border-amber-500/30' };
    if (points >= 500) return { title: 'Upasaka (Devoted Practitioner)', color: 'text-purple-400', bg: 'bg-purple-500/20', border: 'border-purple-500/30' };
    if (points >= 100) return { title: 'Sadhaka (Spiritual Seeker)', color: 'text-primary', bg: 'bg-primary/20', border: 'border-primary/30' };
    return { title: 'Jijnasu (Curious Soul)', color: 'text-blue-400', bg: 'bg-blue-500/20', border: 'border-blue-500/30' };
  };

  const currentTier = getSpiritualTier(karmaPoints);
  const nextTierPoints = karmaPoints >= 1000 ? 2000 : karmaPoints >= 500 ? 1000 : karmaPoints >= 100 ? 500 : 100;
  const karmaProgress = Math.min(100, Math.floor((karmaPoints / nextTierPoints) * 100));

  const recentActivities = [
    ...(userProfile?.karmaMeter?.activities || []).map((a: any, idx: number) => ({
      id: `karma-${idx}`,
      title: a.action || 'Karma Milestone',
      detail: `+${a.points || 0} Karma`,
      timestamp: a.timestamp ? new Date(a.timestamp).toLocaleDateString() : 'Recorded',
    })),
    ...sadhana.logs.map((log) => ({
      id: `sadhana-${log.id}`,
      title: log.title,
      detail: `${log.durationMinutes} min • +${log.karmaAwarded} Karma`,
      timestamp: log.logDate,
    })),
  ].slice(0, 6);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="container mx-auto px-4 py-8 max-w-7xl pt-header pb-24 md:pb-12">
        {/* Header & Tier */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-headline font-bold text-foreground mb-1.5">
              Welcome back, <span className="text-primary">{userProfile?.displayName || user.displayName || 'Seeker'}</span>
            </h1>
            <p className="text-sm text-muted-foreground">
              Daily sadhana tracker, reading progress, and reflection milestones.
            </p>
          </div>

          <div className={`px-4 py-2.5 rounded-2xl border ${currentTier.bg} ${currentTier.border} flex items-center gap-3 shrink-0`}>
            <Award className={`w-6 h-6 ${currentTier.color}`} />
            <div>
              <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">SPIRITUAL TIER</p>
              <p className={`font-bold text-sm ${currentTier.color}`}>{currentTier.title}</p>
            </div>
          </div>
        </div>

        {/* Karma Progress Banner */}
        <Card className="p-6 mb-8 bg-gradient-to-r from-primary/10 via-card to-accent/10 border-primary/20">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-primary/20 text-primary">
                <Flame className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg text-foreground">Karma Meter</h3>
                <p className="text-xs text-muted-foreground">
                  Earned through daily Sadhana check-ins and authentic study sessions
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-3xl font-headline font-bold text-primary">{karmaPoints}</span>
              <span className="text-xs text-muted-foreground block">/ {nextTierPoints} Points to Next Tier</span>
            </div>
          </div>

          <div className="w-full bg-muted/40 rounded-full h-3 overflow-hidden p-0.5 border border-border/50">
            <div
              className="bg-gradient-to-r from-primary to-accent h-full rounded-full transition-all duration-500"
              style={{ width: `${karmaProgress}%` }}
            />
          </div>
        </Card>

        {/* Real Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard icon={BookOpen} label="Pages / Verses Read" value={String(versesRead)} color="text-purple-500" bgColor="bg-purple-500/10" />
          <StatCard icon={Clock} label="Reading Time" value={formatTime(timeSpent)} color="text-cyan-500" bgColor="bg-cyan-500/10" />
          <StatCard icon={TrendingUp} label="Sadhana Streak" value={`${currentStreak} days`} color="text-green-500" bgColor="bg-green-500/10" />
          <StatCard icon={Award} label="Sadhana Sessions" value={String(totalSessions)} color="text-amber-500" bgColor="bg-amber-500/10" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Column */}
          <div className="lg:col-span-2 space-y-6">
            {/* Real 7-Day Sadhana Tracker */}
            <Card className="p-6 bg-card/50 border-border/50">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                  7-Day Sadhana Log
                </h2>
                <Button
                  size="sm"
                  onClick={handleCompleteSadhana}
                  disabled={checkingIn || sadhana.todayCompleted}
                  variant={sadhana.todayCompleted ? 'secondary' : 'default'}
                >
                  {checkingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
                  ) : sadhana.todayCompleted ? (
                    <CheckCircle2 className="w-4 h-4 mr-1.5 text-green-500" />
                  ) : (
                    <Flame className="w-4 h-4 mr-1.5" />
                  )}
                  {sadhana.todayCompleted ? 'Checked In Today' : "Complete Today (+15 Karma)"}
                </Button>
              </div>

              <div className="grid grid-cols-7 gap-2 text-center py-2">
                {weekDays.map((day) => {
                  const done = completedDates.has(day.iso);
                  return (
                    <div key={day.iso} className="space-y-1.5">
                      <div
                        className={`h-12 rounded-xl border flex items-center justify-center transition-colors ${
                          done
                            ? 'bg-primary/20 border-primary/50 text-primary font-bold'
                            : day.isToday
                              ? 'bg-muted/40 border-primary/30 text-muted-foreground border-dashed'
                              : 'bg-muted/20 border-border/40 text-muted-foreground'
                        }`}
                      >
                        {done ? '✓' : day.isToday ? '•' : ''}
                      </div>
                      <span className="text-xs text-muted-foreground block">
                        {day.isToday ? 'Today' : day.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Real Continue Reading */}
            <Card className="p-6 bg-card/50 border-border/50">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-primary" />
                  Continue Reading
                </h2>
                <Link href="/scriptures" className="text-xs text-primary hover:underline">
                  View Library
                </Link>
              </div>

              {loadingData ? (
                <div className="py-6 flex justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : readingProgress.length === 0 ? (
                <div className="p-5 rounded-lg bg-muted/20 border border-dashed border-border text-center space-y-3">
                  <p className="text-sm text-muted-foreground">
                    You have not started reading a scripture volume yet.
                  </p>
                  <Button asChild size="sm" variant="outline">
                    <Link href="/scriptures">Browse Available Scriptures</Link>
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {readingProgress.slice(0, 4).map((item) => (
                    <div
                      key={item.scriptureId}
                      onClick={() => router.push(getScriptureHref(item.scriptureId))}
                      className="p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold mb-1 truncate">
                            {item.scriptureTitle?.en || item.scriptureId}
                          </h3>
                          <p className="text-xs text-muted-foreground mb-2">
                            {item.category || 'Scripture'} • Last read {new Date(item.lastReadAt).toLocaleDateString()}
                          </p>
                          <div className="w-full bg-muted rounded-full h-2">
                            <div
                              className="bg-primary h-2 rounded-full transition-all"
                              style={{ width: `${item.percentComplete}%` }}
                            />
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">
                            Page {item.currentPage} of {item.totalPages} ({item.percentComplete}%)
                          </p>
                        </div>
                        <ArrowRight className="w-5 h-5 text-muted-foreground ml-4 flex-shrink-0" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Real Activity Feed */}
            <Card className="p-6 bg-card/50 border-border/50">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary" />
                Recent Activity
              </h2>

              {recentActivities.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Complete today&apos;s Sadhana or open a book to start building your timeline.
                </p>
              ) : (
                <div className="space-y-3">
                  {recentActivities.map((activity) => (
                    <div key={activity.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted/20">
                      <div className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{activity.title}</p>
                        <p className="text-xs text-muted-foreground">{activity.detail}</p>
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">{activity.timestamp}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {userProfile?.soulID ? (
              <Card className="p-6 bg-card border-border">
                <div className="flex items-center justify-center mb-4">
                  <SudharshanaChakraIcon className="w-16 h-16 text-primary animate-spin-slow motion-reduce:animate-none" />
                </div>
                <div className="text-center">
                  <h3 className="text-lg font-bold mb-1">Your Soul ID</h3>
                  <p className="text-3xl font-headline font-bold text-primary mb-1">
                    #{userProfile.soulID.karmicSignature}
                  </p>
                  <p className="text-xs text-muted-foreground mb-4">
                    {userProfile.soulID.astrology?.rashi || ''} • {userProfile.soulID.astrology?.lagna || 'Vedic'} Lagna
                  </p>
                  <Button variant="outline" size="sm" onClick={() => router.push('/soul-id')}>
                    View Cosmic Chart
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="p-6 bg-card/50 border-primary/20 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-primary mx-auto" />
                <h3 className="font-bold">Unlock Your Soul ID</h3>
                <p className="text-xs text-muted-foreground">
                  Calculate your sidereal Rashi, Nakshatra, and Lagna ascendant.
                </p>
                <Button size="sm" onClick={() => router.push('/soul-id')}>
                  Generate Soul ID
                </Button>
              </Card>
            )}

            {/* Saved Bookmarks */}
            <Card className="p-6 bg-card/50 border-border/50">
              <h3 className="text-lg font-bold mb-3 flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-primary" />
                Saved Bookmarks
              </h3>
              {bookmarks.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Bookmark any page inside the Book Reader to revisit key verses quickly.
                </p>
              ) : (
                <div className="space-y-2">
                  {bookmarks.slice(0, 5).map((bm) => (
                    <div key={bm.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-muted/25">
                      <Link
                        href={getScriptureHref(bm.scriptureId)}
                        className="text-xs font-medium hover:text-primary truncate flex-1"
                      >
                        {bm.label} — <span className="text-muted-foreground">{bm.scriptureId}</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDeleteBookmark(bm.id)}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                        aria-label="Remove bookmark"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Quick Navigation */}
            <Card className="p-6 bg-card/50 border-border/50">
              <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
                <Compass className="w-5 h-5 text-primary" />
                Cosmic Navigation
              </h3>
              <div className="space-y-2">
                <Button variant="outline" className="w-full justify-start" onClick={() => router.push('/scriptures')}>
                  <BookOpen className="w-4 h-4 mr-2 text-primary" />
                  Sacred Scriptures
                </Button>
                <Button variant="outline" className="w-full justify-start" onClick={() => router.push('/cosmos')}>
                  <Sparkles className="w-4 h-4 mr-2 text-accent" />
                  Cosmos & Panchang
                </Button>
                <Button variant="outline" className="w-full justify-start" onClick={() => router.push('/ai-guide')}>
                  <Sparkles className="w-4 h-4 mr-2 text-purple-400" />
                  AI Spiritual Guide
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color, bgColor }: any) {
  return (
    <Card className="p-6 bg-card/50 border-border/50">
      <div className="flex items-center justify-between mb-2">
        <div className={`p-3 rounded-lg ${bgColor}`}>
          <Icon className={`w-6 h-6 ${color}`} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground mb-1">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </Card>
  );
}
