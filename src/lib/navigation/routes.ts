import { Capacitor } from '@capacitor/core';

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getScriptureHref(id: string, chapterId?: string): string {
  if (isCapacitorNative()) {
    const chParam = chapterId ? `&chapterId=${encodeURIComponent(chapterId)}` : '';
    return `/scriptures/view?id=${encodeURIComponent(id)}${chParam}`;
  }
  if (chapterId) {
    return `/scriptures/${encodeURIComponent(id)}/chapter/${encodeURIComponent(chapterId)}`;
  }
  return `/scriptures/${encodeURIComponent(id)}`;
}

export function getBlogHref(slug: string): string {
  if (isCapacitorNative()) {
    return `/blogs/view?slug=${encodeURIComponent(slug)}`;
  }
  return `/blogs/${encodeURIComponent(slug)}`;
}

export function isBookReaderPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname.startsWith('/scriptures/') && pathname !== '/scriptures/';
}

const CHROME_HIDDEN_PREFIXES = [
  '/login',
  '/register',
  '/forgot-password',
  '/onboarding',
  '/scriptures/view',
  '/ai-guide',
  '/admin',
];

export function shouldHideMobileChrome(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (isBookReaderPath(pathname)) return true;
  if (pathname.includes('/chapter/')) return true;
  return CHROME_HIDDEN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
