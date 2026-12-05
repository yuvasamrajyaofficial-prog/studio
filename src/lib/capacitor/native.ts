import { Capacitor } from '@capacitor/core';
import { toast } from 'sonner';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function shareContent(input: { title: string; text?: string; url?: string }) {
  const shareUrl = input.url || (typeof window !== 'undefined' ? window.location.href : '');
  const shareText = input.text || input.title;

  try {
    if (isNativeApp() && Capacitor.isPluginAvailable('Share')) {
      const { Share } = await import('@capacitor/share');
      await Share.share({
        title: input.title,
        text: shareText,
        url: shareUrl,
        dialogTitle: input.title,
      });
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title: input.title, text: shareText, url: shareUrl });
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link copied to clipboard');
    }
  } catch {
    // User cancelled share dialog
  }
}

export async function openExternalUrl(url: string) {
  if (!url) return;
  try {
    if (isNativeApp() && Capacitor.isPluginAvailable('Browser')) {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url });
      return;
    }
  } catch {
    // fallback to browser tab
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function triggerLightHaptic() {
  try {
    if (isNativeApp() && Capacitor.isPluginAvailable('Haptics')) {
      const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
      await Haptics.impact({ style: ImpactStyle.Light });
    }
  } catch {
    // ignore haptic failures on unsupported hardware
  }
}
