import { cfFetch } from '@/lib/cloudflare/client';

export interface WisdomEntry {
  id: string;
  quote: string;
  author?: string;
  source?: string;
  sadhana?: string;
  publishDate: string; // ISO Date YYYY-MM-DD
  published: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export async function getAllWisdomEntries(): Promise<WisdomEntry[]> {
  try {
    const res = await cfFetch<{ entries: WisdomEntry[] }>('/api/wisdom');
    return res.entries || [];
  } catch (error) {
    console.error('Failed to get wisdom entries:', error);
    return [];
  }
}

export async function getWisdomByDate(dateStr: string): Promise<WisdomEntry | null> {
  try {
    const res = await cfFetch<{ wisdom: WisdomEntry | null }>(
      `/api/wisdom?date=${encodeURIComponent(dateStr)}`
    );
    return res.wisdom || null;
  } catch (error) {
    console.error('Failed to get wisdom for date:', error);
    return null;
  }
}

export async function createWisdomEntry(data: Partial<WisdomEntry>): Promise<string> {
  const res = await cfFetch<{ id: string }>('/api/wisdom', {
    method: 'POST',
    body: data,
    requireAuth: true,
  });
  return res.id;
}

export async function updateWisdomEntry(id: string, data: Partial<WisdomEntry>) {
  await cfFetch(`/api/wisdom/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

export async function deleteWisdomEntry(id: string) {
  await cfFetch(`/api/wisdom/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}
