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
  bookTitle?: string;
  bookSubtitle?: string;
  bookDescription?: string;
  bookCategory?: string;
  bookTradition?: string;
  bookYuga?: string;
  bookAuthor?: string;
  bookCoverImage?: string;
}

export interface UploadBookMediaInput {
  file: File;
  title: string;
  description?: string;
  fileType?: 'pdf' | 'image' | 'video';
  orderIndex?: number;
  scriptureId?: string;
  bookTitle?: string;
  bookSubtitle?: string;
  bookDescription?: string;
  bookCategory?: string;
  bookTradition?: string;
  bookYuga?: string;
  bookAuthor?: string;
  bookCoverImage?: string;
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
 * Upload a PDF or media binary directly to Cloudflare Worker (stored in KV + indexed in D1).
 */
export async function uploadBookMediaFile(input: UploadBookMediaInput): Promise<{
  id: string;
  scriptureId?: string | null;
  fileUrl: string;
}> {
  const form = new FormData();
  form.append('file', input.file);
  form.append('title', input.title);
  if (input.description) form.append('description', input.description);
  form.append('fileType', input.fileType || 'pdf');
  form.append('orderIndex', String(input.orderIndex ?? 1));
  if (input.scriptureId) form.append('scriptureId', input.scriptureId);
  if (input.bookTitle) form.append('bookTitle', input.bookTitle);
  if (input.bookSubtitle) form.append('bookSubtitle', input.bookSubtitle);
  if (input.bookDescription) form.append('bookDescription', input.bookDescription);
  if (input.bookCategory) form.append('bookCategory', input.bookCategory);
  if (input.bookTradition) form.append('bookTradition', input.bookTradition);
  if (input.bookYuga) form.append('bookYuga', input.bookYuga);
  if (input.bookAuthor) form.append('bookAuthor', input.bookAuthor);
  if (input.bookCoverImage) form.append('bookCoverImage', input.bookCoverImage);

  return cfFetch<{ success: boolean; id: string; scriptureId?: string | null; fileUrl: string }>(
    '/api/media/upload',
    {
      method: 'POST',
      body: form,
      requireAuth: true,
    }
  );
}

/**
 * Create a new media entry in Cloudflare D1 (used for URL-linked books/media)
 */
export async function createMediaItem(
  item: Omit<MediaItem, 'id' | 'uploadedAt'>
): Promise<{ id: string; scriptureId?: string | null }> {
  const res = await cfFetch<{ id: string; scriptureId?: string | null }>('/api/media', {
    method: 'POST',
    body: item,
    requireAuth: true,
  });
  return res;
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
