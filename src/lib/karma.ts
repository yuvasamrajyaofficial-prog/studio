import { cfFetch } from '@/lib/cloudflare/client';

/**
 * Actions the server rewards. The server owns the point values (cloudflare/worker/src/routes/users.ts
 * KARMA_RULES); the client only names the action. Sadhana karma is granted by the check-in endpoint.
 */
export type KarmaAction = 'SOUL_ID_GENERATED';

export async function claimKarmaReward(userId: string, action: KarmaAction) {
  if (!userId) return;

  try {
    const res = await cfFetch<{ pointsAwarded: number; alreadyAwarded?: boolean }>(
      `/api/users/${encodeURIComponent(userId)}/karma`,
      { method: 'POST', body: { action }, requireAuth: true }
    );
    return { success: true, pointsAwarded: res.pointsAwarded, alreadyAwarded: Boolean(res.alreadyAwarded) };
  } catch (error) {
    console.error(`Failed to claim karma reward ${action}:`, error);
    return { success: false, error };
  }
}
