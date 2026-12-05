import { cfFetch } from '@/lib/cloudflare/client';
import type { UserProfile, SoulID } from '@/types/user';

/**
 * Create a new user profile in Cloudflare D1
 */
export async function createUserProfile(userId: string, data: Partial<UserProfile>) {
  await cfFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'POST',
    body: data,
    requireAuth: true,
  });
}

/**
 * Get user profile from Cloudflare D1
 */
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  try {
    const res = await cfFetch<{ user: UserProfile | null }>(
      `/api/users/${encodeURIComponent(userId)}`,
      { requireAuth: true }
    );
    return res.user || null;
  } catch (error) {
    console.error('Failed to get user profile from Cloudflare D1:', error);
    return null;
  }
}

/**
 * Update user's Soul ID in Cloudflare D1
 */
export async function updateSoulID(userId: string, soulID: SoulID) {
  await cfFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: { soulID },
    requireAuth: true,
  });
}

/**
 * Save registration data to user profile in Cloudflare D1
 */
export async function saveRegistrationData(userId: string, registrationData: any) {
  await cfFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: { registration: registrationData },
    requireAuth: true,
  });
}

/**
 * Update user profile fields in Cloudflare D1
 */
export async function updateUserProfile(userId: string, data: Partial<UserProfile>) {
  await cfFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

/**
 * Increment a specific user stat in Cloudflare D1
 */
export async function incrementUserStat(
  userId: string,
  stat: keyof NonNullable<UserProfile['stats']>,
  value: number = 1
) {
  try {
    await cfFetch(`/api/users/${encodeURIComponent(userId)}/stat`, {
      method: 'POST',
      body: { stat, value },
      requireAuth: true,
    });
  } catch (error) {
    console.error('Failed to increment user stat:', error);
  }
}

export async function checkSoulIdExists(shortId: string): Promise<boolean> {
  try {
    const res = await cfFetch<{ exists: boolean }>(
      `/api/users/soul-id-exists?shortId=${encodeURIComponent(shortId)}`
    );
    return Boolean(res.exists);
  } catch {
    return false;
  }
}

export async function exportUserData(userId: string): Promise<Record<string, unknown>> {
  return cfFetch<Record<string, unknown>>(`/api/users/${encodeURIComponent(userId)}/export`, {
    requireAuth: true,
  });
}

export async function deleteUserAccountData(userId: string): Promise<void> {
  await cfFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}
