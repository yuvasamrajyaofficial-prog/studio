import { cfFetch } from '@/lib/cloudflare/client';

export interface MediaItem {
  id?: string;
  title: string;
  description: string;
  fileUrl: string;
  fileType: 'pdf' | 'image' | 'video';
  fileName: string;
  orderIndex: number;
  scriptureId?: string;
  storagePath?: string;
  uploadedAt?: any;
}

/**
 * Fetch all media items ordered by orderIndex ascending, then uploadedAt descending
 */
export async function getMediaItems(): Promise<MediaItem[]> {
  try {
    const res = await cfFetch<{ items: MediaItem[] }>('/api/media');
    return res.items || [];
  } catch (error) {
    console.error('Error fetching media items from Cloudflare:', error);
    return [];
  }
}

/**
 * Fetch media items for a specific scripture ordered by orderIndex ascending
 */
export async function getMediaItemsByScripture(scriptureId: string): Promise<MediaItem[]> {
  try {
    const res = await cfFetch<{ items: MediaItem[] }>(
      `/api/media?scriptureId=${encodeURIComponent(scriptureId)}`
    );
    return res.items || [];
  } catch (error) {
    console.error('Error fetching media items by scripture:', error);
    return [];
  }
}

/**
 * Create a new media entry in Cloudflare D1
 */
export async function createMediaItem(item: Omit<MediaItem, 'id' | 'uploadedAt'>): Promise<string> {
  const res = await cfFetch<{ id: string }>('/api/media', {
    method: 'POST',
    body: item,
    requireAuth: true,
  });
  return res.id;
}

/**
 * Update an existing media item in Cloudflare D1
 */
export async function updateMediaItem(id: string, data: Partial<MediaItem>): Promise<void> {
  await cfFetch(`/api/media/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

/**
 * Delete a media item from Cloudflare D1
 */
export async function deleteMediaItem(id: string): Promise<void> {
  await cfFetch(`/api/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}
