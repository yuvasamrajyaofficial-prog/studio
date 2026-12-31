'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/auth-context';
import {
  deleteUserAccountData,
  exportUserData,
  updateUserProfile,
} from '@/lib/firebase/firestore';
import { deleteAISettings, getAISettings, saveAISettings, type Provider } from '@/lib/ai/settings-storage';
import { updateProfile } from 'firebase/auth';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  User,
  Bell,
  Shield,
  BookOpen,
  Sparkles,
  Globe,
  Moon,
  Volume2,
  Download,
  Trash2,
  Key,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';

export default function SettingsPage() {
  const { user, userProfile, loading: authLoading, refreshProfile, signOut } = useAuth();
  const { setTheme: applyTheme } = useTheme();
  const router = useRouter();

  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Account
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');

  // Encrypted AI key
  const [apiKey, setApiKey] = useState('');
  const [aiProvider, setAiProvider] = useState<Provider>('gemini');

  // Preferences & notifications
  const [themePref, setThemePref] = useState<'light' | 'dark' | 'system'>('system');
  const [language, setLanguage] = useState('en');
  const [notifDailyWisdom, setNotifDailyWisdom] = useState(true);
  const [notifReadingReminders, setNotifReadingReminders] = useState(false);
  const [notifCommunityUpdates, setNotifCommunityUpdates] = useState(true);

  // Reading & audio
  const [fontSize, setFontSize] = useState<'small' | 'medium' | 'large' | 'xlarge'>('medium');
  const [lineSpacing, setLineSpacing] = useState<'compact' | 'normal' | 'relaxed'>('normal');
  const [showTransliteration, setShowTransliteration] = useState(true);
  const [showWordMeanings, setShowWordMeanings] = useState(false);
  const [ttsVoice, setTtsVoice] = useState('female');
  const [playbackSpeed, setPlaybackSpeed] = useState('1');

  // Privacy
  const [showSoulIdPublicly, setShowSoulIdPublicly] = useState(true);
  const [showReadingProgress, setShowReadingProgress] = useState(false);
  const [allowAiTraining, setAllowAiTraining] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/login');
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;

    getAISettings(user.uid).then((ai) => {
      if (ai) {
        setAiProvider(ai.provider);
        setApiKey(ai.apiKey);
      }
    });

    if (userProfile) {
      setDisplayName(userProfile.displayName || user.displayName || '');
      setBio(userProfile.bio || '');
      setThemePref((userProfile.preferences?.theme as 'light' | 'dark' | 'system') || 'system');
      setLanguage(userProfile.preferences?.language || 'en');
      setNotifDailyWisdom(userProfile.preferences?.notifications?.dailyWisdom ?? true);
      setNotifReadingReminders(userProfile.preferences?.notifications?.readingReminders ?? false);
      setNotifCommunityUpdates(userProfile.preferences?.notifications?.communityUpdates ?? true);

      setFontSize(userProfile.settings?.reading?.fontSize || 'medium');
      setLineSpacing(userProfile.settings?.reading?.lineSpacing || 'normal');
      setShowTransliteration(userProfile.settings?.reading?.showTransliteration ?? true);
      setShowWordMeanings(userProfile.settings?.reading?.showWordMeanings ?? false);
      setTtsVoice(userProfile.settings?.audio?.ttsVoice || 'female');
      setPlaybackSpeed(userProfile.settings?.audio?.playbackSpeed || '1');

      setShowSoulIdPublicly(userProfile.settings?.privacy?.showSoulIdPublicly ?? true);
      setShowReadingProgress(userProfile.settings?.privacy?.showReadingProgress ?? false);
      setAllowAiTraining(userProfile.settings?.privacy?.allowAiTraining ?? true);
    }
  }, [userProfile, user]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const persistPreferencesAndSettings = async () => {
    const readingSettings = {
      fontSize,
      lineSpacing,
      showTransliteration,
      showWordMeanings,
    };
    const audioSettings = { ttsVoice, playbackSpeed };

    if (typeof window !== 'undefined') {
      localStorage.setItem('malola_reading_prefs', JSON.stringify({ ...readingSettings, ...audioSettings }));
    }

    await updateUserProfile(user.uid, {
      displayName: displayName.trim(),
      bio: bio.trim(),
      preferences: {
        ...userProfile?.preferences,
        theme: themePref,
        language,
        notifications: {
          email: userProfile?.preferences?.notifications?.email ?? true,
          push: userProfile?.preferences?.notifications?.push ?? false,
          dailyWisdom: notifDailyWisdom,
          readingReminders: notifReadingReminders,
          communityUpdates: notifCommunityUpdates,
        },
      },
      settings: {
        ...userProfile?.settings,
        reading: readingSettings,
        audio: audioSettings,
        privacy: {
          showSoulIdPublicly,
          showReadingProgress,
          allowAiTraining,
        },
      },
    });
  };

  const handleSaveGeneral = async () => {
    setSaving(true);
    try {
      if (displayName.trim() && displayName.trim() !== user.displayName) {
        await updateProfile(user, { displayName: displayName.trim() });
      }
      applyTheme(themePref);
      await persistPreferencesAndSettings();
      await refreshProfile();
      toast.success('Settings saved to your profile');
    } catch (error) {
      console.error('Error saving settings:', error);
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAI = async () => {
    setSaving(true);
    try {
      if (apiKey.trim()) {
        await saveAISettings(user.uid, {
          provider: aiProvider,
          apiKey: apiKey.trim(),
          isValid: true,
          lastTested: new Date(),
        });
        toast.success('Encrypted AI credentials saved');
      } else {
        await deleteAISettings(user.uid);
        toast.success('Removed personal AI key (using platform default)');
      }
      await refreshProfile();
    } catch (error) {
      console.error('Error saving AI settings:', error);
      toast.error('Failed to save AI settings');
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const payload = await exportUserData(user.uid);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `malola-export-${user.uid.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Personal data export downloaded');
    } catch (error) {
      console.error('Export failed:', error);
      toast.error('Failed to export account data');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteUserAccountData(user.uid);
      try {
        await user.delete();
      } catch (authErr: any) {
        if (authErr?.code === 'auth/requires-recent-login') {
          toast.info('Account data cleared. Sign out and sign back in if you want to remove authentication credentials.');
        }
        await signOut();
      }
      if (typeof window !== 'undefined') {
        localStorage.removeItem('malola_reading_prefs');
      }
      toast.success('Your account data has been permanently deleted');
      router.push('/');
    } catch (error) {
      console.error('Delete account failed:', error);
      toast.error('Failed to delete account data');
    } finally {
      setDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <div className="container mx-auto px-4 py-8 max-w-5xl pt-header pb-24 md:pb-12 flex-1">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Settings</h1>
          <p className="text-muted-foreground">
            Manage your account, AI keys, reading experience, and privacy controls.
          </p>
        </div>

        <Tabs defaultValue="account" className="space-y-6">
          <TabsList className="bg-muted/50 flex-wrap h-auto">
            <TabsTrigger value="account" className="gap-2">
              <User className="w-4 h-4" /> Account
            </TabsTrigger>
            <TabsTrigger value="ai" className="gap-2">
              <Sparkles className="w-4 h-4" /> AI & Keys
            </TabsTrigger>
            <TabsTrigger value="preferences" className="gap-2">
              <Globe className="w-4 h-4" /> Preferences
            </TabsTrigger>
            <TabsTrigger value="scripture" className="gap-2">
              <BookOpen className="w-4 h-4" /> Scripture
            </TabsTrigger>
            <TabsTrigger value="privacy" className="gap-2">
              <Shield className="w-4 h-4" /> Privacy & Data
            </TabsTrigger>
          </TabsList>

          {/* Account Tab */}
          <TabsContent value="account" className="space-y-6">
            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold">Account Information</h2>

              <div>
                <Label htmlFor="displayName">Display Name</Label>
                <Input
                  id="displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                />
              </div>

              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={user.email || ''} disabled className="bg-muted" />
                <p className="text-xs text-muted-foreground mt-1">Managed by Firebase Authentication</p>
              </div>

              <div>
                <Label htmlFor="bio">Bio (Optional)</Label>
                <Input
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell fellow seekers about your path..."
                />
              </div>

              <Button onClick={handleSaveGeneral} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Changes
              </Button>
            </Card>
          </TabsContent>

          {/* AI Settings Tab */}
          <TabsContent value="ai" className="space-y-6">
            <Card className="p-6 space-y-6">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-primary" />
                  <h2 className="text-xl font-bold">Personal AI Configuration</h2>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/settings/ai">
                    Test & Manage Keys <ExternalLink className="w-3.5 h-3.5 ml-1.5" />
                  </Link>
                </Button>
              </div>

              <div>
                <Label>AI Provider</Label>
                <Select value={aiProvider} onValueChange={(v) => setAiProvider(v as Provider)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select Provider" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gemini">Google Gemini</SelectItem>
                    <SelectItem value="openai">OpenAI (GPT-4o)</SelectItem>
                    <SelectItem value="claude">Anthropic Claude</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="apiKey">API Key (Encrypted with AES-GCM)</Label>
                <div className="relative">
                  <Key className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="apiKey"
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={`Enter your ${aiProvider} API key (leave empty to remove)`}
                    className="pl-9"
                  />
                </div>
              </div>

              <Button onClick={handleSaveAI} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Encrypted AI Key
              </Button>
            </Card>
          </TabsContent>

          {/* Preferences Tab */}
          <TabsContent value="preferences" className="space-y-6">
            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Globe className="w-5 h-5" /> Language & Appearance
              </h2>

              <div>
                <Label>Interface Language</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="hi">हिन्दी (Hindi)</SelectItem>
                    <SelectItem value="sa">संस्कृत (Sanskrit)</SelectItem>
                    <SelectItem value="kn">ಕನ್ನಡ (Kannada)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div>
                  <Label className="flex items-center gap-2"><Moon className="w-4 h-4" /> Theme</Label>
                  <p className="text-sm text-muted-foreground">Choose your preferred visual theme</p>
                </div>
                <Select
                  value={themePref}
                  onValueChange={(v) => {
                    const next = v as 'light' | 'dark' | 'system';
                    setThemePref(next);
                    applyTheme(next);
                  }}
                >
                  <SelectTrigger className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </Card>

            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Bell className="w-5 h-5" /> Notifications
              </h2>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Daily Wisdom</Label>
                  <p className="text-sm text-muted-foreground">Receive daily wisdom updates</p>
                </div>
                <Switch checked={notifDailyWisdom} onCheckedChange={setNotifDailyWisdom} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Reading Reminders</Label>
                  <p className="text-sm text-muted-foreground">Remind me to continue my daily practice &amp; reading</p>
                </div>
                <Switch checked={notifReadingReminders} onCheckedChange={setNotifReadingReminders} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Community Updates</Label>
                  <p className="text-sm text-muted-foreground">Replies and discussions in Community Circles</p>
                </div>
                <Switch checked={notifCommunityUpdates} onCheckedChange={setNotifCommunityUpdates} />
              </div>

              <Button onClick={handleSaveGeneral} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Preferences
              </Button>
            </Card>
          </TabsContent>

          {/* Scripture Tab */}
          <TabsContent value="scripture" className="space-y-6">
            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold">Reading Preferences</h2>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label>Font Size</Label>
                  <Select value={fontSize} onValueChange={(v) => setFontSize(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="small">Small</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="large">Large</SelectItem>
                      <SelectItem value="xlarge">Extra Large</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Line Spacing</Label>
                  <Select value={lineSpacing} onValueChange={(v) => setLineSpacing(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compact">Compact</SelectItem>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="relaxed">Relaxed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Transliteration</Label>
                  <p className="text-sm text-muted-foreground">Display IAST pronunciation guide</p>
                </div>
                <Switch checked={showTransliteration} onCheckedChange={setShowTransliteration} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Word Meanings</Label>
                  <p className="text-sm text-muted-foreground">Inline word-by-word translations</p>
                </div>
                <Switch checked={showWordMeanings} onCheckedChange={setShowWordMeanings} />
              </div>
            </Card>

            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Volume2 className="w-5 h-5" /> Audio & Recitation
              </h2>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label>TTS Voice</Label>
                  <Select value={ttsVoice} onValueChange={setTtsVoice}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male (Sanskrit)</SelectItem>
                      <SelectItem value="female">Female (Sanskrit)</SelectItem>
                      <SelectItem value="male-en">Male (English)</SelectItem>
                      <SelectItem value="female-en">Female (English)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Playback Speed</Label>
                  <Select value={playbackSpeed} onValueChange={setPlaybackSpeed}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0.75">0.75x</SelectItem>
                      <SelectItem value="1">1x (Normal)</SelectItem>
                      <SelectItem value="1.25">1.25x</SelectItem>
                      <SelectItem value="1.5">1.5x</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Button onClick={handleSaveGeneral} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Scripture & Audio Settings
              </Button>
            </Card>
          </TabsContent>

          {/* Privacy Tab */}
          <TabsContent value="privacy" className="space-y-6">
            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold">Privacy Controls</h2>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Soul ID Publicly</Label>
                  <p className="text-sm text-muted-foreground">Display Soul ID handle on your profile</p>
                </div>
                <Switch checked={showSoulIdPublicly} onCheckedChange={setShowSoulIdPublicly} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Show Reading Progress</Label>
                  <p className="text-sm text-muted-foreground">Share active study milestones</p>
                </div>
                <Switch checked={showReadingProgress} onCheckedChange={setShowReadingProgress} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label>Allow AI Usage Telemetry</Label>
                  <p className="text-sm text-muted-foreground">Log anonymized latency & quality metrics</p>
                </div>
                <Switch checked={allowAiTraining} onCheckedChange={setAllowAiTraining} />
              </div>

              <Button onClick={handleSaveGeneral} disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Privacy Controls
              </Button>
            </Card>

            <Card className="p-6 space-y-5">
              <h2 className="text-xl font-bold">Data Management</h2>

              <div>
                <Label>Download Your Data</Label>
                <p className="text-sm text-muted-foreground mb-2">
                  Export your profile, reading progress, bookmarks, daily practice logs, chat history, and posts as JSON.
                </p>
                <Button variant="outline" className="gap-2" onClick={handleExportData} disabled={exporting}>
                  {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Download My Data (.json)
                </Button>
              </div>

              <div className="pt-4 border-t">
                <Label className="text-destructive">Danger Zone</Label>
                <p className="text-sm text-muted-foreground mb-4">
                  Permanently delete your saved profile records, uploaded files, chats, and account access.
                </p>
                <Button variant="destructive" className="gap-2" onClick={() => setDeleteDialogOpen(true)}>
                  <Trash2 className="w-4 h-4" />
                  Delete Account Data
                </Button>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Account Permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes your MALOLA profile, Sadhana streaks, reading bookmarks, chat history, and community posts. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Deleting...' : 'Delete Permanently'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
}
