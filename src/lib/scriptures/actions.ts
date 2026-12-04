import { cfFetch } from '@/lib/cloudflare/client';
import { Scripture, Chapter, Verse } from '@/types/scripture';
import type { MediaItem } from '@/lib/firebase/media';

export interface GetScripturesOptions {
  availableOnly?: boolean;
}

export async function getScriptures(options: GetScripturesOptions = {}): Promise<Scripture[]> {
  try {
    const query = options.availableOnly ? '?available=1' : '';
    const res = await cfFetch<{ scriptures: Scripture[] }>(`/api/scriptures${query}`);
    return res.scriptures || [];
  } catch (error) {
    console.error('Failed to fetch scriptures from Cloudflare:', error);
    return [];
  }
}

export async function getScriptureBySlug(slug: string): Promise<Scripture | null> {
  try {
    const res = await cfFetch<{ scripture: Scripture }>(`/api/scriptures/${encodeURIComponent(slug)}`);
    return res.scripture || null;
  } catch {
    return null;
  }
}

export interface ScriptureBookPayload {
  scripture: Scripture;
  chapters: Chapter[];
  verses: Verse[];
  media: MediaItem[];
}

export async function getScriptureBookData(id: string): Promise<ScriptureBookPayload | null> {
  try {
    const res = await cfFetch<ScriptureBookPayload>(
      `/api/scriptures/${encodeURIComponent(id)}?withContent=1`
    );
    if (!res?.scripture) return null;
    return {
      scripture: res.scripture,
      chapters: res.chapters || [],
      verses: res.verses || [],
      media: res.media || [],
    };
  } catch {
    return null;
  }
}

export async function getChapters(scriptureId: string): Promise<Chapter[]> {
  try {
    const res = await cfFetch<{ chapters: Chapter[] }>(
      `/api/scriptures/${encodeURIComponent(scriptureId)}/chapters`
    );
    return res.chapters || [];
  } catch {
    return [];
  }
}

export async function getVerses(scriptureId: string, chapterId: string): Promise<Verse[]> {
  try {
    const res = await cfFetch<{ verses: Verse[] }>(
      `/api/chapters/${encodeURIComponent(chapterId)}/verses`
    );
    return res.verses || [];
  } catch {
    return [];
  }
}

export async function recalculateScriptureCounts(scriptureId: string) {
  try {
    const res = await cfFetch<{ success: boolean; totalChapters: number; totalVerses: number }>(
      `/api/scriptures/${encodeURIComponent(scriptureId)}/recalculate`,
      { method: 'POST', requireAuth: true }
    );
    return {
      success: true,
      totalChapters: res.totalChapters,
      totalVerses: res.totalVerses,
    };
  } catch (error) {
    console.error(`Failed to recalculate counts for scripture ${scriptureId}:`, error);
    return { success: false, error };
  }
}
