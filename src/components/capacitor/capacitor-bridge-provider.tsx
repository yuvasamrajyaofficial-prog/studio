'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import { WifiOff } from 'lucide-react';
import { openExternalUrl } from '@/lib/capacitor/native';

export function CapacitorBridgeProvider() {
  const pathname = usePathname();
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cleanups: Array<() => void> = [];
    let cancelled = false;

    (async () => {
      // Hide splash screen smoothly once web UI mounts
      if (Capacitor.isPluginAvailable('SplashScreen')) {
        const { SplashScreen } = await import('@capacitor/splash-screen');
        await SplashScreen.hide().catch(() => {});
      }

      // Network connectivity listener
      if (Capacitor.isPluginAvailable('Network')) {
        const { Network } = await import('@capacitor/network');
        const initial = await Network.getStatus();
        if (!cancelled) setIsOffline(!initial.connected);
        const listener = await Network.addListener('networkStatusChange', (status) => {
          setIsOffline(!status.connected);
        });
        cleanups.push(() => {
          void listener.remove();
        });
      }

      // Hardware back button routing on Android
      if (Capacitor.isPluginAvailable('App')) {
        const { App } = await import('@capacitor/app');
        const listener = await App.addListener('backButton', ({ canGoBack }) => {
          const isRoot =
            pathname === '/' ||
            pathname === '/cosmos' ||
            pathname === '/scriptures' ||
            pathname === '/dashboard';

          if (!isRoot && (canGoBack || window.history.length > 1)) {
            window.history.back();
          } else {
            void App.exitApp();
          }
        });
        cleanups.push(() => {
          void listener.remove();
        });
      }
    })();

    // Route external _blank links through Chrome Custom Tabs / system browser
    const onDocumentClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('a');
      if (!target) return;
      const href = target.getAttribute('href');
      if (!href) return;
      if (
        (href.startsWith('https://') || href.startsWith('http://')) &&
        !href.includes('malola-api.yuvasamrajyaofficial.workers.dev') &&
        target.getAttribute('target') === '_blank'
      ) {
        e.preventDefault();
        void openExternalUrl(href);
      }
    };

    document.addEventListener('click', onDocumentClick);
    cleanups.push(() => document.removeEventListener('click', onDocumentClick));

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
    };
  }, [pathname]);

  if (!isOffline) return null;

  return (
    <div
      className="fixed top-2 left-1/2 -translate-x-1/2 z-[100] px-3.5 py-1.5 rounded-full bg-amber-500 text-black text-xs font-semibold shadow-lg flex items-center gap-1.5"
      style={{ marginTop: 'var(--safe-area-inset-top, env(safe-area-inset-top, 0px))' }}
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached tools stay active</span>
    </div>
  );
}
