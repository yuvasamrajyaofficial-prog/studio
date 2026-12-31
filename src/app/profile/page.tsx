'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { updateProfile } from 'firebase/auth';
import { useAuth } from '@/contexts/auth-context';
import { createUserProfile, getUserProfile, updateUserProfile } from '@/lib/firebase/firestore';
import { uploadProfilePicture } from '@/lib/firebase/storage';
import {
  getAllReadingProgress,
  getBookmarks,
  getSadhanaSummary,
  type BookmarkItem,
  type ReadingProgressItem,
  type SadhanaSummary,
} from '@/lib/cloudflare/progress';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  User,
  Mail,
  Sparkles,
  Activity,
  Settings,
  LogOut,
  Edit,
  Moon,
  Sun,
  BookOpen,
  Flame,
  Bookmark,
  Upload,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import type { UserProfile } from '@/types/user';
import { getKarmicGlowColor } from '@/lib/soul-id-calculator';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Header } from '@/components/layout/header';
import { BackButton } from '@/components/ui/back-button';
import { SudharshanaChakraIcon } from '@/components/icons/sudharshana-chakra';
import { getScriptureHref } from '@/lib/navigation/routes';

export default function ProfilePage() {
  const router = useRouter();
  const { user, userProfile: contextProfile, loading: authLoading, signOut, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [readingProgress, setReadingProgress] = useState<ReadingProgressItem[]>([]);
  const [sadhana, setSadhana] = useState<SadhanaSummary | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);

  // Edit profile modal state
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login');
      return;
    }

    let cancelled = false;
    const loadAll = async () => {
      try {
        let userProfile = contextProfile || (await getUserProfile(user.uid));
        if (!userProfile) {
          await createUserProfile(user.uid, {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || undefined,
            photoURL: user.photoURL || undefined,
            karmaMeter: { points: 0, level: 1, glowColor: '#4ECDC4', activities: [] },
            stats: {
              scripturesRead: 0,
              totalReadingTime: 0,
              aiChatSessions: 0,
              favoriteScriptures: [],
              communitiesJoined: [],
            },
            preferences: {
              theme: 'dark',
              language: 'English',
              notifications: { email: true, push: false, dailyWisdom: true },
            },
          });
          userProfile = await getUserProfile(user.uid);
        }

        const [progressList, sadhanaData, bookmarkList] = await Promise.all([
          getAllReadingProgress(),
          getSadhanaSummary(),
          getBookmarks(),
        ]);

        if (!cancelled) {
          setProfile(userProfile);
          setReadingProgress(progressList);
          setSadhana(sadhanaData);
          setBookmarks(bookmarkList);
        }
      } catch (error) {
        console.error('Error loading profile:', error);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadAll();
    return () => {
      cancelled = true;
    };
  }, [user, contextProfile, authLoading, router]);

  const openEditDialog = () => {
    setEditName(profile?.displayName || user?.displayName || '');
    setEditBio(profile?.bio || '');
    setAvatarFile(null);
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    setSavingEdit(true);
    try {
      let nextPhotoUrl = profile.photoURL || user.photoURL || undefined;
      if (avatarFile) {
        nextPhotoUrl = await uploadProfilePicture(user.uid, avatarFile);
      }

      if (editName.trim() !== (user.displayName || '') || (nextPhotoUrl && nextPhotoUrl !== user.photoURL)) {
        await updateProfile(user, {
          displayName: editName.trim() || undefined,
          photoURL: nextPhotoUrl,
        });
      }

      await updateUserProfile(user.uid, {
        displayName: editName.trim(),
        bio: editBio.trim(),
        ...(nextPhotoUrl ? { photoURL: nextPhotoUrl } : {}),
      });

      const updated = await getUserProfile(user.uid);
      if (updated) setProfile(updated);
      await refreshProfile();
      setEditOpen(false);
      toast.success('Profile updated');
    } catch (error) {
      console.error('Failed to update profile:', error);
      toast.error('Failed to update profile');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  const handleThemeChange = async () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    if (user && profile) {
      await updateUserProfile(user.uid, {
        preferences: { ...profile.preferences, theme: newTheme },
      });
      await refreshProfile();
    }
    toast.success(`Theme changed to ${newTheme} mode`);
  };

  const handleLanguageChange = async () => {
    if (!user || !profile) return;
    const currentLang = profile.registration?.language || 'English';
    const newLang = currentLang === 'English' ? 'Sanskrit' : 'English';

    try {
      await updateUserProfile(user.uid, {
        registration: { ...profile.registration, language: newLang },
      });
      setProfile({
        ...profile,
        registration: { ...profile.registration, language: newLang },
      });
      await refreshProfile();
      toast.success(`Language changed to ${newLang}`);
    } catch {
      toast.error('Failed to update language');
    }
  };

  if (isLoading || authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-foreground text-xl">Profile not found</div>
      </div>
    );
  }

  const glowColor = profile.soulID ? getKarmicGlowColor(profile.soulID.psychology) : '#4ECDC4';

  return (
    <div className="min-h-screen bg-background relative overflow-hidden transition-colors duration-300 flex flex-col">
      <Header />

      <div className="relative z-10 container mx-auto px-4 py-6 md:py-8 max-w-6xl flex-1 pt-header pb-24 md:pb-12">
        <div className="mb-6 flex items-center justify-between">
          <BackButton label="Back to Sanctuary" href="/cosmos" />
          <Button
            variant="outline"
            size="sm"
            className="border-red-500/50 text-red-400 hover:bg-red-500/10"
            onClick={handleSignOut}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </Button>
        </div>

        {/* Profile Header Card */}
        <Card className="bg-card border-border p-6 sm:p-8 rounded-2xl mb-6 shadow-sm">
          <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
            <Avatar className="w-24 h-24 border-2" style={{ borderColor: glowColor }}>
              <AvatarImage src={profile.photoURL || ''} />
              <AvatarFallback className="text-2xl font-bold bg-primary/15 text-primary">
                {profile.displayName?.[0] || profile.email?.[0]?.toUpperCase() || 'S'}
              </AvatarFallback>
            </Avatar>

            <div className="flex-1 text-center md:text-left">
              <h1 className="text-3xl font-bold text-foreground mb-1">
                {profile.displayName || 'Spiritual Seeker'}
              </h1>
              {profile.bio && (
                <p className="text-sm text-muted-foreground mb-2 max-w-xl">{profile.bio}</p>
              )}
              <p className="text-muted-foreground mb-4 flex items-center gap-2 justify-center md:justify-start text-sm">
                <Mail className="w-4 h-4" />
                {profile.email}
              </p>

              {profile.soulID && (
                <div className="mb-4 flex flex-wrap gap-2 justify-center md:justify-start">
                  <Badge
                    className="text-sm px-3.5 py-1.5 font-mono"
                    style={{
                      backgroundColor: `${glowColor}20`,
                      color: glowColor,
                      borderColor: glowColor,
                    }}
                  >
                    Soul #{profile.soulID.karmicSignature}
                  </Badge>
                  {profile.soulID.shortId && (
                    <Badge variant="outline" className="font-mono text-sm">
                      {profile.soulID.shortId}
                    </Badge>
                  )}
                </div>
              )}

              <div className="flex gap-6 flex-wrap justify-center md:justify-start">
                <div>
                  <div className="text-2xl font-bold text-amber-400">
                    {profile.karmaMeter?.level || 1}
                  </div>
                  <div className="text-xs text-muted-foreground">Growth Level</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-purple-400">
                    {profile.karmaMeter?.points ?? profile.karma ?? 0}
                  </div>
                  <div className="text-xs text-muted-foreground">Wisdom Points</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-blue-400">
                    {readingProgress.length || profile.stats?.scripturesRead || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">Books Read</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-green-400">
                    {sadhana?.currentStreak || 0}d
                  </div>
                  <div className="text-xs text-muted-foreground">Practice Streak</div>
                </div>
              </div>
            </div>

            <Button onClick={openEditDialog}>
              <Edit className="w-4 h-4 mr-2" />
              Edit Profile
            </Button>
          </div>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="bg-card/50 border-border/50 backdrop-blur-xl mb-6">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="soul-id">Soul ID</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="settings">Quick Settings</TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <Card className="bg-card/50 border-border/50 backdrop-blur-xl p-6 rounded-3xl">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <User className="w-5 h-5 text-amber-400" />
                  Personal & Cultural Context
                </h2>
                <Button asChild variant="outline" size="sm">
                  <Link href="/soul-id">Update Profile</Link>
                </Button>
              </div>

              {profile.registration || profile.culturalContext ? (
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-muted-foreground text-xs uppercase">Country</label>
                    <p className="text-foreground font-medium">
                      {profile.registration?.country || profile.culturalContext?.country || 'Not set'}
                    </p>
                  </div>
                  <div>
                    <label className="text-muted-foreground text-xs uppercase">Language</label>
                    <p className="text-foreground font-medium">
                      {profile.registration?.language || profile.preferences?.language || 'English'}
                    </p>
                  </div>
                  <div>
                    <label className="text-muted-foreground text-xs uppercase">Spiritual Path</label>
                    <p className="text-foreground font-medium">
                      {profile.registration?.religion || profile.culturalContext?.religion || 'Not set'}
                    </p>
                  </div>
                  <div>
                    <label className="text-muted-foreground text-xs uppercase">Birth Date</label>
                    <p className="text-foreground font-medium">
                      {profile.soulID?.astrology?.dateOfBirth || profile.registration?.dateOfBirth || 'Not set'}
                    </p>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-muted-foreground text-xs uppercase">Interests</label>
                    <div className="flex gap-2 flex-wrap mt-1">
                      {(profile.registration?.interests || profile.culturalContext?.interests || []).length === 0 ? (
                        <span className="text-sm text-muted-foreground">None selected</span>
                      ) : (
                        (profile.registration?.interests || profile.culturalContext?.interests || []).map((interest) => (
                          <Badge key={interest} variant="secondary">
                            {interest}
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  No registration details found.
                </div>
              )}
            </Card>

            <Card className="bg-card/50 border-border/50 backdrop-blur-xl p-6 rounded-3xl">
              <h2 className="text-xl font-bold text-foreground mb-4 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-400" />
                Reflection Meter
              </h2>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between mb-2">
                    <span className="text-muted-foreground">Level {profile.karmaMeter?.level || 1}</span>
                    <span className="text-foreground font-bold">
                      {profile.karmaMeter?.points ?? profile.karma ?? 0} points
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-3">
                    <div
                      className="h-3 rounded-full bg-gradient-to-r from-purple-500 to-amber-500"
                      style={{ width: `${(profile.karmaMeter?.points || 0) % 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </TabsContent>

          {/* Soul ID Tab */}
          <TabsContent value="soul-id">
            <Card className="bg-card/50 border-border/50 backdrop-blur-xl p-8 rounded-3xl">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-foreground">Your Soul ID</h2>
                <Button asChild size="sm" variant="outline">
                  <Link href="/soul-id">Recalculate Chart</Link>
                </Button>
              </div>

              {profile.soulID ? (
                <div className="max-w-md mx-auto space-y-6">
                  <div className="text-center">
                    <div className="relative inline-flex items-center justify-center mb-3">
                      <div className="absolute inset-0 bg-primary/20 blur-2xl rounded-full animate-pulse pointer-events-none" />
                      <SudharshanaChakraIcon className="w-16 h-16 text-primary animate-spin-slow motion-reduce:animate-none relative z-10" />
                    </div>
                    <p className="text-3xl font-mono font-bold text-foreground mb-1">
                      #{profile.soulID.karmicSignature}
                    </p>
                    {profile.soulID.shortId && (
                      <p className="text-primary font-mono text-sm mb-2">{profile.soulID.shortId}</p>
                    )}
                    <p className="text-xs text-muted-foreground font-mono">{profile.soulID.signatureHash}</p>
                  </div>

                  {profile.soulID.astrology && (
                    <div className="bg-muted/50 rounded-2xl p-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Lagna:</span>
                        <span className="text-foreground font-medium">{profile.soulID.astrology.lagna}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Rashi:</span>
                        <span className="text-foreground font-medium">{profile.soulID.astrology.rashi}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Nakshatra:</span>
                        <span className="text-foreground font-medium">{profile.soulID.astrology.nakshatra}</span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12">
                  <p className="text-muted-foreground mb-4">Soul ID not generated yet</p>
                  <Button asChild>
                    <Link href="/soul-id">Generate Soul ID</Link>
                  </Button>
                </div>
              )}
            </Card>
          </TabsContent>

          {/* Real Activity Tab */}
          <TabsContent value="activity" className="space-y-6">
            <Card className="bg-card/50 border-border/50 backdrop-blur-xl p-6 rounded-3xl space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Activity className="w-5 h-5 text-blue-400" />
                  Live Activity & Reading Log
                </h2>
                <Button asChild size="sm" variant="outline">
                  <Link href="/dashboard">
                    Full Dashboard <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </Button>
              </div>

              <div className="grid sm:grid-cols-4 gap-4">
                <div className="bg-muted/50 rounded-2xl p-4 text-center">
                  <div className="text-2xl font-bold text-amber-400 mb-1">
                    {readingProgress.length || profile.stats?.scripturesRead || 0}
                  </div>
                  <div className="text-muted-foreground text-xs">Active Books</div>
                </div>
                <div className="bg-muted/50 rounded-2xl p-4 text-center">
                  <div className="text-2xl font-bold text-purple-400 mb-1">
                    {profile.stats?.aiChatSessions || 0}
                  </div>
                  <div className="text-muted-foreground text-xs">AI Sessions</div>
                </div>
                <div className="bg-muted/50 rounded-2xl p-4 text-center">
                  <div className="text-2xl font-bold text-blue-400 mb-1">
                    {profile.stats?.totalReadingTime || 0}m
                  </div>
                  <div className="text-muted-foreground text-xs">Reading Time</div>
                </div>
                <div className="bg-muted/50 rounded-2xl p-4 text-center">
                  <div className="text-2xl font-bold text-green-400 mb-1">
                    {bookmarks.length}
                  </div>
                  <div className="text-muted-foreground text-xs">Bookmarks</div>
                </div>
              </div>

              {readingProgress.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-primary" /> Recent Books
                  </h3>
                  {readingProgress.slice(0, 3).map((item) => (
                    <Link
                      key={item.scriptureId}
                      href={getScriptureHref(item.scriptureId)}
                      className="flex items-center justify-between p-3 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors"
                    >
                      <span className="text-sm font-medium">
                        {item.scriptureTitle?.en || item.scriptureId}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Page {item.currentPage}/{item.totalPages} ({item.percentComplete}%)
                      </span>
                    </Link>
                  ))}
                </div>
              )}

              {sadhana && sadhana.logs.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-400" /> Recent Practice Logs
                  </h3>
                  {sadhana.logs.slice(0, 3).map((log) => (
                    <div key={log.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/30 text-sm">
                      <span>{log.title}</span>
                      <span className="text-xs text-muted-foreground">{log.logDate}</span>
                    </div>
                  ))}
                </div>
              )}

              {readingProgress.length === 0 && (!sadhana || sadhana.logs.length === 0) && (
                <div className="text-center text-sm text-muted-foreground py-4">
                  Open a book or log a daily reflection from your Dashboard to see live progress here.
                </div>
              )}
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings">
            <Card className="bg-card/50 border-border/50 backdrop-blur-xl p-6 rounded-3xl space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Settings className="w-5 h-5 text-muted-foreground" />
                  Quick Account Preferences
                </h2>
                <Button asChild size="sm">
                  <Link href="/settings">Open Full Settings</Link>
                </Button>
              </div>

              <div className="flex items-center justify-between py-3 border-b border-border/50">
                <div>
                  <h3 className="text-foreground font-medium">Theme</h3>
                  <p className="text-muted-foreground text-sm capitalize">{theme} mode</p>
                </div>
                <Button variant="outline" size="sm" onClick={handleThemeChange}>
                  {theme === 'dark' ? <Sun className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
                  Switch to {theme === 'dark' ? 'Light' : 'Dark'}
                </Button>
              </div>

              <div className="flex items-center justify-between py-3 border-b border-border/50">
                <div>
                  <h3 className="text-foreground font-medium">Language</h3>
                  <p className="text-muted-foreground text-sm">{profile.registration?.language || 'English'}</p>
                </div>
                <Button variant="outline" size="sm" onClick={handleLanguageChange}>
                  Switch to {profile.registration?.language === 'English' ? 'Sanskrit' : 'English'}
                </Button>
              </div>

              <div className="pt-4">
                <Button variant="destructive" className="w-full" onClick={handleSignOut}>
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out
                </Button>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Profile Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>
              Update your display name, short bio, or upload a profile portrait.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Display Name</Label>
              <Input
                id="edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-bio">Short Bio</Label>
              <Input
                id="edit-bio"
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                placeholder="Exploring world philosophy, mindfulness, and classic books..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-avatar">Profile Portrait (Optional, Image &lt; 5MB)</Label>
              <div className="flex items-center gap-3">
                <Input
                  id="edit-avatar"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                />
                {avatarFile && <Upload className="w-4 h-4 text-primary shrink-0" />}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Profile
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
