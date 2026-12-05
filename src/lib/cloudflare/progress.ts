import { cfFetch } from '@/lib/cloudflare/client';

export interface ReadingProgressItem {
  scriptureId: string;
  mediaId?: string;
  chapterId?: string;
  currentPage: number;
  totalPages: number;
  percentComplete: number;
  lastReadAt: string;
  scriptureTitle?: { en?: string; sa?: string };
  category?: string;
  coverImage?: string;
}

export interface BookmarkItem {
  id: string;
  scriptureId: string;
  chapterId?: string;
  pageNumber: number;
  label: string;
  note?: string;
  createdAt: string;
}

export interface SadhanaLogItem {
  id: string;
  logDate: string;
  sadhanaType: string;
  title: string;
  notes?: string;
  durationMinutes: number;
  karmaAwarded: number;
  createdAt: string;
}

export interface SadhanaSummary {
  todayCompleted: boolean;
  currentStreak: number;
  totalCompleted: number;
  logs: SadhanaLogItem[];
}

export async function getAllReadingProgress(): Promise<ReadingProgressItem[]> {
  try {
    const res = await cfFetch<{ progress: ReadingProgressItem[] }>('/api/progress', {
      requireAuth: true,
    });
    return res.progress || [];
  } catch {
    return [];
  }
}

export async function getScriptureProgress(scriptureId: string): Promise<ReadingProgressItem | null> {
  try {
    const res = await cfFetch<{ progress: ReadingProgressItem | null }>(
      `/api/progress?scriptureId=${encodeURIComponent(scriptureId)}`,
      { requireAuth: true }
    );
    return res.progress || null;
  } catch {
    return null;
  }
}

export async function saveReadingProgress(input: {
  scriptureId: string;
  mediaId?: string;
  chapterId?: string;
  currentPage: number;
  totalPages: number;
  deltaMinutes?: number;
}) {
  return cfFetch<{ success: boolean; currentPage: number; totalPages: number; percentComplete: number }>(
    '/api/progress',
    {
      method: 'PUT',
      body: input,
      requireAuth: true,
    }
  );
}

export async function getBookmarks(scriptureId?: string): Promise<BookmarkItem[]> {
  try {
    const query = scriptureId ? `?scriptureId=${encodeURIComponent(scriptureId)}` : '';
    const res = await cfFetch<{ bookmarks: BookmarkItem[] }>(`/api/bookmarks${query}`, {
      requireAuth: true,
    });
    return res.bookmarks || [];
  } catch {
    return [];
  }
}

export async function createBookmark(input: {
  scriptureId: string;
  chapterId?: string;
  pageNumber: number;
  label?: string;
  note?: string;
}): Promise<string> {
  const res = await cfFetch<{ id: string }>('/api/bookmarks', {
    method: 'POST',
    body: input,
    requireAuth: true,
  });
  return res.id;
}

export async function deleteBookmark(bookmarkId: string): Promise<void> {
  await cfFetch(`/api/bookmarks/${encodeURIComponent(bookmarkId)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

export async function getSadhanaSummary(): Promise<SadhanaSummary> {
  try {
    return await cfFetch<SadhanaSummary>('/api/sadhana', { requireAuth: true });
  } catch {
    return { todayCompleted: false, currentStreak: 0, totalCompleted: 0, logs: [] };
  }
}

export async function checkInSadhana(input: {
  logDate?: string;
  sadhanaType?: string;
  title?: string;
  notes?: string;
  durationMinutes?: number;
}) {
  return cfFetch<{
    success: boolean;
    alreadyCompleted?: boolean;
    karmaAwarded: number;
    points?: number;
    level?: number;
    currentStreak?: number;
  }>('/api/sadhana/check-in', {
    method: 'POST',
    body: input,
    requireAuth: true,
  });
}
