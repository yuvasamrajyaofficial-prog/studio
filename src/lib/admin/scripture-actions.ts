import { cfFetch } from '@/lib/cloudflare/client';
import { Scripture, Chapter, Verse } from '@/types/scripture';

// --- Scriptures ---

export async function getAllScriptures(): Promise<Scripture[]> {
  const res = await cfFetch<{ scriptures: Scripture[] }>('/api/scriptures');
  return res.scriptures || [];
}

export async function getScriptureById(id: string): Promise<Scripture | null> {
  try {
    const res = await cfFetch<{ scripture: Scripture }>(`/api/scriptures/${encodeURIComponent(id)}`);
    return res.scripture || null;
  } catch {
    return null;
  }
}

export async function createScripture(data: Partial<Scripture>): Promise<string> {
  const res = await cfFetch<{ id: string }>('/api/scriptures', {
    method: 'POST',
    body: data,
    requireAuth: true,
  });
  return res.id;
}

export async function updateScripture(id: string, data: Partial<Scripture>) {
  await cfFetch(`/api/scriptures/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

export async function deleteScripture(id: string) {
  await cfFetch(`/api/scriptures/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

// --- Chapters ---

export async function getChapters(scriptureId: string): Promise<Chapter[]> {
  const res = await cfFetch<{ chapters: Chapter[] }>(
    `/api/scriptures/${encodeURIComponent(scriptureId)}/chapters`
  );
  return res.chapters || [];
}

export async function createChapter(scriptureId: string, data: Partial<Chapter>): Promise<string> {
  const res = await cfFetch<{ id: string }>(
    `/api/scriptures/${encodeURIComponent(scriptureId)}/chapters`,
    {
      method: 'POST',
      body: data,
      requireAuth: true,
    }
  );
  return res.id;
}

export async function updateChapter(scriptureId: string, chapterId: string, data: Partial<Chapter>) {
  await cfFetch(
    `/api/scriptures/${encodeURIComponent(scriptureId)}/chapters/${encodeURIComponent(chapterId)}`,
    {
      method: 'PATCH',
      body: data,
      requireAuth: true,
    }
  );
}

export async function deleteChapter(scriptureId: string, chapterId: string) {
  await cfFetch(
    `/api/scriptures/${encodeURIComponent(scriptureId)}/chapters/${encodeURIComponent(chapterId)}`,
    {
      method: 'DELETE',
      requireAuth: true,
    }
  );
}

// --- Verses ---

export async function getVerses(scriptureId: string, chapterId: string): Promise<Verse[]> {
  const res = await cfFetch<{ verses: Verse[] }>(
    `/api/chapters/${encodeURIComponent(chapterId)}/verses`
  );
  return res.verses || [];
}

export async function createVerse(scriptureId: string, chapterId: string, data: Partial<Verse>): Promise<string> {
  const res = await cfFetch<{ id: string }>(
    `/api/chapters/${encodeURIComponent(chapterId)}/verses`,
    {
      method: 'POST',
      body: { ...data, scriptureId },
      requireAuth: true,
    }
  );
  return res.id;
}

export async function updateVerse(scriptureId: string, chapterId: string, verseId: string, data: Partial<Verse>) {
  await cfFetch(`/api/verses/${encodeURIComponent(verseId)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

export async function deleteVerse(scriptureId: string, chapterId: string, verseId: string) {
  await cfFetch(`/api/verses/${encodeURIComponent(verseId)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}
