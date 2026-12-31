import type { UserProfile } from '@/types/user';

/**
 * Whether to show admin UI. Reads the profile the API returns, whose `isAdmin` is computed by the
 * same rule the API's guards enforce (configured + verified email, or an admin role in D1).
 * There is deliberately no client-side email list: the server is the single source of truth.
 */
export function isAdminProfile(profile?: Pick<UserProfile, 'isAdmin' | 'role'> | null): boolean {
  return Boolean(profile?.isAdmin || profile?.role === 'admin');
}

export const ADMIN_CONFIG = {
  maxUploadSize: 24 * 1024 * 1024, // 24 MiB (Cloudflare KV value limit is 25 MiB)
  supportedFileTypes: [
    'application/pdf',
    'application/epub+zip',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'audio/mpeg',
    'audio/wav',
    'video/mp4',
  ],
};
