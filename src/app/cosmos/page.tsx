'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SudharshanaChakraIcon } from '@/components/icons/sudharshana-chakra';
import {
  BookOpen,
  Sparkles,
  Heart,
  Users,
  Star,
  Zap,
  Video,
  Compass,
  Moon,
  Sun,
  Clock,
  Sunrise,
  Sunset,
  Flame,
  CheckCircle2,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { getRealTimePanchang, PLACE_PRESETS } from '@/lib/panchang-calculator';
import {
  checkInSadhana,
  getAllReadingProgress,
  getSadhanaSummary,
  type ReadingProgressItem,
  type SadhanaSummary,
} from '@/lib/cloudflare/progress';
import { cn } from '@/lib/utils';
import { getScriptureHref } from '@/lib/navigation/routes';
import { toast } from 'sonner';

export default function CosmosPage() {
  const { user, userProfile, loading: authLoading, refreshProfile } = useAuth();
  const router = useRouter();

  const [selectedDateISO, setSelectedDateISO] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedPlace, setSelectedPlace] = useState(PLACE_PRESETS[0].label);
  const [sadhana, setSadhana] = useState<SadhanaSummary | null>(null);
  const [latestReading, setLatestReading] = useState<ReadingProgressItem | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login');
    }
  }, [user, authLoading, router]);

  useEffect(() => {
    if (!user) return;
    if (userProfile?.soulID?.astrology?.placeOfBirth) {
      setSelectedPlace(userProfile.soulID.astrology.placeOfBirth);
    }

    let cancelled = false;
    Promise.all([getSadhanaSummary(), getAllReadingProgress()]).then(([sSummary, progressList]) => {
      if (cancelled) return;
      setSadhana(sSummary);
      setLatestReading(progressList[0] || null);
    });
    return () => {
      cancelled = true;
    };
  }, [user, userProfile?.soulID?.astrology?.placeOfBirth]);

  const panchang = useMemo(() => {
    const placeObj =
      PLACE_PRESETS.find((p) => p.label === selectedPlace) || selectedPlace;
    const now = new Date();
    const isToday = selectedDateISO === now.toISOString().slice(0, 10);
    const targetDate = isToday ? now : new Date(`${selectedDateISO}T06:00:00Z`);
    return getRealTimePanchang(targetDate, placeObj);
  }, [selectedDateISO, selectedPlace]);

  const handleDailyCheckIn = async () => {
    setCheckingIn(true);
    try {
      const res = await checkInSadhana({
        title: `Panchang Sadhana (${panchang.tithi.paksha} ${panchang.tithi.name})`,
        durationMinutes: 15,
      });
      if (res.alreadyCompleted) {
        toast.info("Today's Sadhana is already recorded");
      } else {
        toast.success(`Sadhana complete! +${res.karmaAwarded} Karma earned`);
      }
      const [updatedSummary] = await Promise.all([getSadhanaSummary(), refreshProfile()]);
      setSadhana(updatedSummary);
    } catch (error) {
      console.error('Sadhana check-in error:', error);
      toast.error('Could not record Sadhana check-in');
    } finally {
      setCheckingIn(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const soulID = userProfile?.soulID;
  const username =
    userProfile?.displayName ||
    user.displayName ||
    userProfile?.email?.split('@')[0] ||
    'Seeker';

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />

      <main className="flex-1 pt-header pb-24 md:pb-8">
        {/* Hero Welcome Section */}
        <section className="relative py-10 md:py-14 border-b border-border/60 overflow-hidden">
          <div className="container mx-auto px-4 text-center relative z-10">
            <div className="mb-6 relative inline-flex items-center justify-center">
              <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full animate-pulse pointer-events-none" />
              <SudharshanaChakraIcon className="w-24 h-24 md:w-32 md:h-32 text-primary animate-spin-slow motion-reduce:animate-none relative z-10" />
            </div>

            <h1 className="font-headline text-3xl md:text-4xl font-bold mb-2.5 text-foreground">
              Welcome to the Cosmos, <span className="text-primary">{username}</span>
            </h1>

            {soulID ? (
              <div className="space-y-3">
                <p className="text-base md:text-lg text-muted-foreground font-body">
                  Soul ID: <span className="text-primary font-mono font-bold">#{soulID.karmicSignature}</span>
                  {soulID.shortId ? <span className="ml-2 font-mono text-sm">({soulID.shortId})</span> : null}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-primary" />
                    {soulID.astrology?.rashi || 'Unknown'} Rashi
                  </span>
                  <span>•</span>
                  <span>{soulID.astrology?.nakshatra || 'Unknown'} Nakshatra</span>
                  <span>•</span>
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-accent" />
                    {soulID.psychology?.dominantGuna || 'Sattva'} Dominant
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-4 mt-2">
                <p className="max-w-xl mx-auto text-muted-foreground">
                  Your spiritual blueprint has not been calculated yet.
                </p>
                <Button asChild className="rounded-full px-7">
                  <Link href="/soul-id">
                    <Sparkles className="w-4 h-4 mr-2" />
                    Generate Soul ID
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* Live Astronomical Panchang Bar */}
        <section className="py-8 bg-card/40 border-b border-border/60">
          <div className="container mx-auto px-4 max-w-6xl space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-primary font-bold font-headline text-lg">
                  <Compass className="w-5 h-5" />
                  <span>Vedic Cosmic Panchang</span>
                </div>
                <p className="text-xs text-muted-foreground font-mono mt-0.5">
                  {panchang.vara} • Lahiri Ayanamsa {panchang.ephemeris.ayanamsaDeg.toFixed(2)}° • Sun {panchang.sunRashi}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  value={selectedDateISO}
                  onChange={(e) => e.target.value && setSelectedDateISO(e.target.value)}
                  className="w-auto h-9 bg-background/60 text-xs"
                />
                <select
                  value={selectedPlace}
                  onChange={(e) => setSelectedPlace(e.target.value)}
                  className="h-9 rounded-md border border-border bg-background/60 px-3 text-xs text-foreground"
                >
                  {!PLACE_PRESETS.some((p) => p.label === selectedPlace) && (
                    <option value={selectedPlace}>{selectedPlace}</option>
                  )}
                  {PLACE_PRESETS.map((p) => (
                    <option key={p.label} value={p.label}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-background/60 border border-primary/20 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Moon className="w-3.5 h-3.5 text-primary" />
                    TITHI ({panchang.tithi.paksha})
                  </span>
                  <span className="font-mono">{panchang.tithi.percentageCompleted}%</span>
                </div>
                <p className="font-bold text-foreground">{panchang.tithi.name}</p>
                <div className="h-1.5 rounded-full bg-muted/50 overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${panchang.tithi.percentageCompleted}%` }} />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-background/60 border border-accent/20 space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Star className="w-3.5 h-3.5 text-accent" />
                  <span>NAKSHATRA (Pada {panchang.nakshatra.pada})</span>
                </div>
                <p className="font-bold text-foreground">{panchang.nakshatra.name}</p>
                <p className="text-xs text-muted-foreground">
                  Deity: {panchang.nakshatra.deity} • Ruler: {panchang.nakshatra.ruler}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-background/60 border border-purple-500/20 space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Sun className="w-3.5 h-3.5 text-purple-400" />
                  <span>YOGA & KARANA</span>
                </div>
                <p className="font-bold text-foreground">{panchang.yoga.name} Yoga</p>
                <p className="text-xs text-muted-foreground">
                  {panchang.karana.name} Karana • {panchang.yoga.meaning}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-background/60 border border-amber-500/20 space-y-1">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span>MUHURTA & RAHU KALAM</span>
                </div>
                <p className="font-semibold text-sm text-foreground">
                  Abhijit: {panchang.auspiciousTime.abhijitMuhurta}
                </p>
                <p className="text-xs text-destructive flex items-center gap-2">
                  <span>Rahu: {panchang.rahuKalam.start}-{panchang.rahuKalam.end}</span>
                </p>
                <p className="text-[11px] text-muted-foreground flex items-center gap-3 pt-0.5">
                  <span className="inline-flex items-center gap-1"><Sunrise className="w-3 h-3" /> {panchang.sunrise}</span>
                  <span className="inline-flex items-center gap-1"><Sunset className="w-3 h-3" /> {panchang.sunset}</span>
                </p>
              </div>
            </div>

            {/* Sadhana Check-in & Reading Resume Strip */}
            <div className="grid md:grid-cols-2 gap-4 pt-2">
              <Card className="p-4 bg-background/60 border-primary/20 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-primary/15 text-primary">
                    <Flame className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">
                      Daily Sadhana Check-In ({sadhana?.currentStreak || 0} day streak)
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {sadhana?.todayCompleted
                        ? 'Completed today — stay mindful and serene.'
                        : 'Log today’s contemplation or reading (+15 Karma).'}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={checkingIn || Boolean(sadhana?.todayCompleted)}
                  onClick={handleDailyCheckIn}
                  variant={sadhana?.todayCompleted ? 'secondary' : 'default'}
                >
                  {checkingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : sadhana?.todayCompleted ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 mr-1.5 text-green-500" />
                      Done
                    </>
                  ) : (
                    'Complete'
                  )}
                </Button>
              </Card>

              <Card className="p-4 bg-background/60 border-border/60 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-blue-500/15 text-blue-400">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">
                      {latestReading
                        ? `Resume: ${latestReading.scriptureTitle?.en || latestReading.scriptureId}`
                        : 'Open Sacred Library'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {latestReading
                        ? `Page ${latestReading.currentPage} of ${latestReading.totalPages} (${latestReading.percentComplete}%)`
                        : 'Read authentic scriptures & uploaded PDF volumes.'}
                    </p>
                  </div>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={latestReading ? getScriptureHref(latestReading.scriptureId) : '/scriptures'}>
                    Open
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </Button>
              </Card>
            </div>
          </div>
        </section>

        {/* Portal Grid */}
        <section className="py-12 bg-card/30">
          <div className="container mx-auto px-4 max-w-6xl">
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              <DashboardCard
                icon={BookOpen}
                title="Sacred Scriptures"
                description="Explore the cosmic library of ancient wisdom and books"
                href="/scriptures"
                gradient="from-blue-500/10 to-cyan-500/10"
                borderColor="border-blue-500/20"
                iconColor="text-blue-500"
              />
              <DashboardCard
                icon={Video}
                title="Cosmic Media Vault"
                description="Explore audio chants, guided videos, and scripture PDFs"
                href="/media"
                gradient="from-red-500/10 to-amber-500/10"
                borderColor="border-red-500/20"
                iconColor="text-red-500"
              />
              <DashboardCard
                icon={Sparkles}
                title="AI Spiritual Guide"
                description="Converse with your personalized dharmic AI guide"
                href="/ai-guide"
                gradient="from-purple-500/10 to-pink-500/10"
                borderColor="border-purple-500/20"
                iconColor="text-purple-500"
              />
              <DashboardCard
                icon={Heart}
                title="Your Soul Journey"
                description="Track sadhana streaks, reading progress, and karma"
                href="/dashboard"
                gradient="from-amber-500/10 to-orange-500/10"
                borderColor="border-amber-500/20"
                iconColor="text-amber-500"
              />
              <DashboardCard
                icon={Users}
                title="Soul Circles"
                description="Connect and share reflections with fellow seekers"
                href="/community"
                gradient="from-green-500/10 to-emerald-500/10"
                borderColor="border-green-500/20"
                iconColor="text-green-500"
              />
              <DashboardCard
                icon={Star}
                title="Soul Profile"
                description="View and recalculate your sidereal Soul ID chart"
                href="/soul-id"
                gradient="from-yellow-500/10 to-amber-500/10"
                borderColor="border-yellow-500/20"
                iconColor="text-yellow-500"
              />
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function DashboardCard({
  icon: Icon,
  title,
  description,
  href,
  iconColor,
}: {
  icon: any;
  title: string;
  description: string;
  href: string;
  gradient: string;
  borderColor: string;
  iconColor: string;
}) {
  return (
    <Link href={href}>
      <Card className="p-6 h-full bg-card border border-border hover:border-primary/50 transition-colors group cursor-pointer">
        <div className="h-11 w-11 rounded-xl bg-muted flex items-center justify-center mb-4">
          <Icon className={cn('h-5 w-5', iconColor)} />
        </div>
        <h3 className="text-lg font-headline font-bold text-foreground mb-1.5 group-hover:text-primary transition-colors">
          {title}
        </h3>
        <p className="text-muted-foreground text-sm font-body">{description}</p>
      </Card>
    </Link>
  );
}
