'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Key,
  Check,
  X,
  Loader2,
  Eye,
  EyeOff,
  ExternalLink,
  ChevronLeft,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import {
  deleteAISettings,
  getAISettings,
  saveAISettings,
  testAPIKey,
  type AISettings,
  type Provider,
} from '@/lib/ai/settings-storage';
import { describeApiError } from '@/lib/cloudflare/client';

export default function AISettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [selectedProvider, setSelectedProvider] = useState<Provider>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [currentSettings, setCurrentSettings] = useState<AISettings | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/login');
    } else {
      loadSettings();
    }
  }, [user, authLoading, router]);

  const loadSettings = async () => {
    if (!user) return;
    const settings = await getAISettings(user.uid);
    if (settings) {
      setCurrentSettings(settings);
      setSelectedProvider(settings.provider);
      setApiKey(settings.apiKey);
    } else {
      setCurrentSettings(null);
    }
  };

  const handleTestKey = async () => {
    if (!apiKey.trim()) return;

    setIsTesting(true);
    setTestResult(null);

    try {
      const result = await testAPIKey(selectedProvider, apiKey);
      setTestResult(result);
    } catch {
      setTestResult({
        success: false,
        message: 'Failed to test API key. Please check your connection.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    if (!user || !apiKey.trim()) return;

    setIsSaving(true);
    try {
      await saveAISettings(user.uid, {
        provider: selectedProvider,
        apiKey: apiKey.trim(),
        isValid: testResult ? testResult.success : true,
        lastTested: new Date(),
      });

      setTestResult({
        success: true,
        message: 'Encrypted AI key saved to your account.',
      });

      await loadSettings();
    } catch (error) {
      setTestResult({
        success: false,
        message: describeApiError(error, 'Failed to save settings. Please try again.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveKey = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      await deleteAISettings(user.uid);
      setApiKey('');
      setCurrentSettings(null);
      setTestResult({ success: true, message: 'Personal AI key removed.' });
    } catch {
      setTestResult({ success: false, message: 'Failed to remove key.' });
    } finally {
      setIsSaving(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pt-safe pb-24 md:pb-12">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="mb-8">
          <Link
            href="/ai-guide"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>Back to AI Guide</span>
          </Link>
          <h1 className="text-3xl font-bold text-foreground mb-2">AI Settings</h1>
          <p className="text-muted-foreground">
            Configure your personal AI provider and key (or use MALOLA&apos;s built-in Gemini guide).
          </p>
        </div>

        <Card className="bg-card border-border p-6 sm:p-8 rounded-2xl shadow-sm">
          <div className="mb-8">
            <Label className="text-foreground text-lg mb-4 block">Choose AI Provider</Label>
            <div className="grid md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setSelectedProvider('gemini')}
                className={`p-6 rounded-2xl border-2 text-left transition-all ${
                  selectedProvider === 'gemini'
                    ? 'border-primary bg-primary/10'
                    : 'border-border/50 hover:border-border bg-muted/20'
                }`}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-blue-500 rounded-lg flex items-center justify-center">
                    <Key className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h3 className="text-foreground font-bold">Gemini</h3>
                    <p className="text-xs text-green-400">Free tier</p>
                  </div>
                </div>
                <p className="text-muted-foreground text-sm">Google&apos;s Gemini models</p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedProvider('openai')}
                className={`p-6 rounded-2xl border-2 text-left transition-all ${
                  selectedProvider === 'openai'
                    ? 'border-primary bg-primary/10'
                    : 'border-border/50 hover:border-border bg-muted/20'
                }`}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-green-500 to-teal-500 rounded-lg flex items-center justify-center">
                    <Key className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h3 className="text-foreground font-bold">OpenAI</h3>
                    <p className="text-xs text-amber-400">API key</p>
                  </div>
                </div>
                <p className="text-muted-foreground text-sm">GPT-4o & GPT-4o-mini</p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedProvider('claude')}
                className={`p-6 rounded-2xl border-2 text-left transition-all ${
                  selectedProvider === 'claude'
                    ? 'border-primary bg-primary/10'
                    : 'border-border/50 hover:border-border bg-muted/20'
                }`}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-red-500 rounded-lg flex items-center justify-center">
                    <Key className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h3 className="text-foreground font-bold">Claude</h3>
                    <p className="text-xs text-amber-400">API key</p>
                  </div>
                </div>
                <p className="text-muted-foreground text-sm">Anthropic Claude models</p>
              </button>
            </div>
          </div>

          <div className="mb-6">
            <Label htmlFor="apiKey" className="text-foreground text-lg mb-2 block">
              API Key
            </Label>
            <div className="relative">
              <Input
                id="apiKey"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={`Enter your ${selectedProvider} API key...`}
                className="bg-muted/20 border-border/50 text-foreground pr-12"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div className="mt-3">
              <a
                href={
                  selectedProvider === 'gemini'
                    ? 'https://aistudio.google.com/app/apikey'
                    : selectedProvider === 'openai'
                      ? 'https://platform.openai.com/api-keys'
                      : 'https://console.anthropic.com/settings/keys'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary/80"
              >
                Get {selectedProvider} API key
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {testResult && (
            <div
              className={`mb-6 p-4 rounded-lg flex items-center gap-3 ${
                testResult.success
                  ? 'bg-green-500/10 border border-green-500/30'
                  : 'bg-red-500/10 border border-red-500/30'
              }`}
            >
              {testResult.success ? (
                <Check className="w-5 h-5 text-green-400" />
              ) : (
                <X className="w-5 h-5 text-red-400" />
              )}
              <p className={testResult.success ? 'text-green-400' : 'text-red-400'}>
                {testResult.message}
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              onClick={handleTestKey}
              disabled={!apiKey.trim() || isTesting}
              variant="outline"
              className="flex-1 border-border/50 text-foreground hover:bg-muted"
            >
              {isTesting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Testing...
                </>
              ) : (
                <>
                  <Key className="w-4 h-4 mr-2" />
                  Test Connection
                </>
              )}
            </Button>
            <Button
              onClick={handleSave}
              disabled={!apiKey.trim() || isSaving}
              className="flex-1 bg-gradient-to-r from-amber-500 to-purple-600 hover:from-amber-600 hover:to-purple-700"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Settings'
              )}
            </Button>
            {currentSettings && (
              <Button
                type="button"
                variant="destructive"
                onClick={handleRemoveKey}
                disabled={isSaving}
              >
                <Trash2 className="w-4 h-4 mr-1.5" />
                Clear Key
              </Button>
            )}
          </div>

          {currentSettings && (
            <div className="mt-6 pt-6 border-t border-border/50">
              <p className="text-muted-foreground text-sm">
                Connected to <strong className="capitalize">{currentSettings.provider}</strong>
                {currentSettings.lastTested
                  ? ` • Last updated ${new Date(currentSettings.lastTested).toLocaleString()}`
                  : ''}
              </p>
            </div>
          )}
        </Card>

        <Card className="bg-card border-border p-6 rounded-2xl mt-6">
          <h3 className="text-foreground font-bold mb-2">Security & Privacy</h3>
          <ul className="text-muted-foreground text-sm space-y-1">
            <li>• Your API key is sent over HTTPS and encrypted on our server (AES-256-GCM) with a secret that never reaches the browser.</li>
            <li>• The encrypted key is tied to your account and cannot be decrypted for anyone else.</li>
            <li>• You can remove or rotate your key at any time using Clear Key.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
