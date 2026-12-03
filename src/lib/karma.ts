import { cfFetch } from '@/lib/cloudflare/client';

export const KARMA_REWARDS = {
  SADHANA_COMPLETE: 25,
  SCRIPTURE_CHAPTER_READ: 50,
  POST_CREATED: 15,
  COMMENT_CREATED: 10,
  SOUL_ID_GENERATED: 100,
};

export async function awardKarmaPoints(userId: string, points: number, reason: string) {
  if (!userId || points <= 0) return;

  try {
    await cfFetch(`/api/users/${encodeURIComponent(userId)}/karma`, {
      method: 'POST',
      body: { points, action: reason },
      requireAuth: true,
    });
    return { success: true, pointsAwarded: points, reason };
  } catch (error) {
    console.error(`Failed to award karma to ${userId}:`, error);
    return { success: false, error };
  }
}
