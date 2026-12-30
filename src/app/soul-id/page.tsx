'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { checkSoulIdExists, updateSoulID } from '@/lib/firebase/firestore';
import { buildShortIdCandidate, calculateSoulID, getKarmicGlowColor } from '@/lib/soul-id-calculator';
import { PLACE_PRESETS } from '@/lib/panchang-calculator';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { SudharshanaChakraIcon } from '@/components/icons/sudharshana-chakra';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Sparkles,
  Calendar,
  Clock,
  MapPin,
  Loader2,
  Star,
  Copy,
  Check,
  Compass,
  ArrowRight,
  AtSign,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';

export default function SoulIDPage() {
  const { user, userProfile, loading: authLoading, refreshProfile } = useAuth();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);

  const [formData, setFormData] = useState({
    dateOfBirth: '',
    timeOfBirth: '',
    placeOfBirth: 'Kashi (Varanasi), India',
    shortId: '',
  });

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (userProfile?.soulID) {
      setFormData({
        dateOfBirth: userProfile.soulID.astrology?.dateOfBirth || '',
        timeOfBirth: userProfile.soulID.astrology?.timeOfBirth || '',
        placeOfBirth: userProfile.soulID.astrology?.placeOfBirth || 'Kashi (Varanasi), India',
        shortId: userProfile.soulID.shortId || '',
      });
    } else if (user && !formData.shortId) {
      setFormData((prev) => ({
        ...prev,
        shortId: buildShortIdCandidate(userProfile?.displayName || user.displayName),
      }));
    }
  }, [user, userProfile]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please sign in to generate your Soul ID');
      return;
    }

    setIsLoading(true);
    try {
      const nextSoulID = calculateSoulID(
        {
          dateOfBirth: formData.dateOfBirth,
          timeOfBirth: formData.timeOfBirth,
          placeOfBirth: formData.placeOfBirth,
        },
        userProfile?.soulID?.psychology
      );

      let normalizedHandle = formData.shortId.trim().toLowerCase().replace(/\s+/g, '_');
      if (!normalizedHandle) {
        normalizedHandle = buildShortIdCandidate(
          userProfile?.displayName || user.displayName,
          nextSoulID.karmicSignature
        );
      } else if (!normalizedHandle.startsWith('@')) {
        normalizedHandle = `@${normalizedHandle}`;
      }

      const existingHandle = userProfile?.soulID?.shortId?.toLowerCase();
      if (normalizedHandle !== existingHandle) {
        const taken = await checkSoulIdExists(normalizedHandle);
        if (taken) {
          normalizedHandle = buildShortIdCandidate(
            normalizedHandle.replace(/^@/, ''),
            nextSoulID.karmicSignature
          );
          toast.info(`Handle unavailable; assigned ${normalizedHandle}`);
        }
      }

      nextSoulID.shortId = normalizedHandle;
      await updateSoulID(user.uid, nextSoulID);
      await refreshProfile();
      setFormData((prev) => ({ ...prev, shortId: normalizedHandle }));
      toast.success('Soul ID calculated & saved to your cosmic profile');
    } catch (error) {
      console.error('Failed to generate Soul ID:', error);
      toast.error('Failed to calculate Soul ID. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyHandle = async () => {
    const val = userProfile?.soulID?.shortId;
    if (!val) return;
    await navigator.clipboard.writeText(val);
    setCopiedHandle(true);
    toast.success('Soul handle copied');
    setTimeout(() => setCopiedHandle(false), 1800);
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const currentSoul = userProfile?.soulID;
  const glowColor = currentSoul ? getKarmicGlowColor(currentSoul.psychology) : '#fbbf24';

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary/30">
      <Header />

      <main className="flex-1 container mx-auto px-4 pt-header pb-24 md:pb-16 max-w-5xl">
        <div className="text-center mb-10">
          <Badge variant="outline" className="mb-3 border-primary/30 text-primary">
            Lahiri Sidereal Ephemeris • Chitrapaksha Ayanamsa
          </Badge>
          <h1 className="font-headline text-3xl md:text-5xl font-bold mb-3">
            Your Cosmic <span className="text-primary">Soul ID</span>
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Reveal your sidereal Janma Rashi, Nakshatra, Lagna ascendant, and Guna-Dosha resonance from exact astronomical coordinates.
          </p>
        </div>

        <div className={`grid gap-8 ${currentSoul ? 'lg:grid-cols-2 items-start' : 'max-w-lg mx-auto'}`}>
          {currentSoul && (
            <div>
              <Card className="bg-card border-border shadow-sm overflow-hidden">
                <div
                  className="h-1.5 w-full"
                  style={{ background: glowColor }}
                />
                <CardHeader className="text-center pb-4">
                  <div className="mx-auto mb-3 relative inline-flex items-center justify-center">
                    <div className="absolute inset-0 bg-primary/20 blur-2xl rounded-full animate-pulse pointer-events-none" />
                    <SudharshanaChakraIcon className="w-16 h-16 text-primary animate-spin-slow motion-reduce:animate-none relative z-10" />
                  </div>
                  <CardTitle className="text-2xl font-headline">
                    #{currentSoul.karmicSignature}
                  </CardTitle>
                  {currentSoul.shortId && (
                    <div className="flex items-center justify-center gap-2 mt-1">
                      <span className="font-mono text-sm text-primary">{currentSoul.shortId}</span>
                      <button
                        type="button"
                        onClick={handleCopyHandle}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                        aria-label="Copy Soul handle"
                      >
                        {copiedHandle ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                  <CardDescription className="text-xs font-mono pt-1">
                    {currentSoul.astrology?.placeOfBirth || 'Unknown Place'} • {currentSoul.astrology?.dateOfBirth || '—'} {currentSoul.astrology?.timeOfBirth || ''}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-6">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Rashi</p>
                      <p className="font-semibold text-sm">{currentSoul.astrology?.rashi || '—'}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Nakshatra</p>
                      <p className="font-semibold text-sm">{currentSoul.astrology?.nakshatra || '—'}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
                      <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">Lagna</p>
                      <p className="font-semibold text-sm">{currentSoul.astrology?.lagna || '—'}</p>
                    </div>
                  </div>

                  {/* Guna Balance */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-primary" />
                        Dominant Guna: <strong className="text-primary">{currentSoul.psychology.dominantGuna}</strong>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Prakriti: {currentSoul.psychology.dosha}
                      </span>
                    </div>
                    {[
                      { label: 'Sattva (Clarity)', value: currentSoul.psychology.gunaBalance.sattva, color: 'bg-amber-400' },
                      { label: 'Rajas (Action)', value: currentSoul.psychology.gunaBalance.rajas, color: 'bg-rose-500' },
                      { label: 'Tamas (Rest)', value: currentSoul.psychology.gunaBalance.tamas, color: 'bg-blue-500' },
                    ].map((bar) => (
                      <div key={bar.label} className="space-y-1">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{bar.label}</span>
                          <span>{bar.value}%</span>
                        </div>
                        <div className="h-2 bg-muted/40 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${Math.min(100, bar.value)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Traits */}
                  <div className="flex flex-wrap gap-2">
                    {currentSoul.psychology.personalityTraits.map((trait) => (
                      <Badge key={trait} variant="secondary" className="text-xs">
                        {trait}
                      </Badge>
                    ))}
                  </div>

                  <div className="flex gap-3 pt-2">
                    <Button asChild variant="outline" className="flex-1">
                      <Link href="/cosmos">
                        <Compass className="w-4 h-4 mr-2" />
                        Open Cosmos
                      </Link>
                    </Button>
                    <Button asChild className="flex-1">
                      <Link href="/dashboard">
                        Dashboard
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          <div>
            <Card className="bg-card border-border shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 font-headline text-2xl">
                  <Sparkles className="w-5 h-5 text-primary" />
                  {currentSoul ? 'Recalculate Birth Alignment' : 'Generate Your Soul ID'}
                </CardTitle>
                <CardDescription>
                  Enter your birth details to compute your sidereal chart and claim your unique handle.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleGenerate} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="dob">Date of Birth</Label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="dob"
                        type="date"
                        required
                        value={formData.dateOfBirth}
                        onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                        className="pl-10 bg-muted/20 border-border/50"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="tob">Time of Birth (Local Time)</Label>
                    <div className="relative">
                      <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="tob"
                        type="time"
                        required
                        value={formData.timeOfBirth}
                        onChange={(e) => setFormData({ ...formData, timeOfBirth: e.target.value })}
                        className="pl-10 bg-muted/20 border-border/50"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="pob">Place of Birth</Label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="pob"
                        type="text"
                        placeholder="City, Country"
                        required
                        value={formData.placeOfBirth}
                        onChange={(e) => setFormData({ ...formData, placeOfBirth: e.target.value })}
                        className="pl-10 bg-muted/20 border-border/50"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {PLACE_PRESETS.slice(0, 5).map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setFormData({ ...formData, placeOfBirth: preset.label })}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-muted/40 hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors"
                        >
                          {preset.label.split(',')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="shortId">Cosmic Handle (Unique)</Label>
                    <div className="relative">
                      <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="shortId"
                        type="text"
                        placeholder="@seeker_108"
                        value={formData.shortId}
                        onChange={(e) => setFormData({ ...formData, shortId: e.target.value })}
                        className="pl-10 bg-muted/20 border-border/50 font-mono text-sm"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="w-full h-11 font-semibold"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Computing Ephemeris Alignment...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 mr-2" />
                        {currentSoul ? 'Recalculate Soul ID' : 'Reveal My Soul ID'}
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
