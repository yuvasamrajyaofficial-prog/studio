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
  maxUploadSize: 50 * 1024 * 1024, // 50MB
  supportedFileTypes: ['audio/mp3', 'audio/wav', 'image/jpeg', 'image/png'],
};
