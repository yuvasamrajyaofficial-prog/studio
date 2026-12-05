import { cfFetch, getCloudflareApiBase } from '@/lib/cloudflare/client';

export interface UploadedAsset {
  id: string;
  kvKey: string;
  url: string;
  contentType: string;
  sizeBytes: number;
  fileName: string;
}

/**
 * Upload any file/blob to Cloudflare KV + D1 storage index via malola-api.
 */
export async function uploadToCloudflareStorage(
  file: Blob,
  options: {
    folder?: string;
    fileName?: string;
    assetId?: string;
  } = {}
): Promise<UploadedAsset> {
  const form = new FormData();
  const namedFile =
    file instanceof File
      ? file
      : new File([file], options.fileName || 'upload.bin', {
          type: file.type || 'application/octet-stream',
        });
  form.append('file', namedFile);
  if (options.folder) form.append('folder', options.folder);
  if (options.assetId) form.append('assetId', options.assetId);

  const res = await cfFetch<UploadedAsset & { success: boolean }>('/api/storage/upload', {
    method: 'POST',
    body: form,
    requireAuth: true,
  });

  return {
    id: res.id,
    kvKey: res.kvKey,
    url: res.url,
    contentType: res.contentType,
    sizeBytes: res.sizeBytes,
    fileName: res.fileName,
  };
}

/**
 * Upload user profile picture to Cloudflare KV Storage.
 */
export async function uploadProfilePicture(userId: string, file: File): Promise<string> {
  const asset = await uploadToCloudflareStorage(file, {
    folder: 'profile-pictures',
    fileName: file.name || `avatar-${userId}.jpg`,
    assetId: `avatar_${userId}`,
  });
  return asset.url;
}

/**
 * Upload Soul ID card image to Cloudflare KV Storage.
 */
export async function uploadSoulIDCard(userId: string, imageBlob: Blob): Promise<string> {
  const asset = await uploadToCloudflareStorage(imageBlob, {
    folder: 'soul-id-cards',
    fileName: `soul-id-${userId}.png`,
    assetId: `soulcard_${userId}`,
  });
  return asset.url;
}

/**
 * Upload general media file (image, video, pdf) to Cloudflare KV Storage.
 */
export async function uploadMediaFile(
  file: File,
  folder: string = 'user-uploads'
): Promise<string> {
  const asset = await uploadToCloudflareStorage(file, {
    folder,
    fileName: file.name,
  });
  return asset.url;
}

/**
 * Delete an uploaded file from Cloudflare KV Storage.
 */
export async function deleteFile(filePathOrUrl: string): Promise<void> {
  if (!filePathOrUrl) return;
  try {
    await cfFetch(`/api/storage/by-path?path=${encodeURIComponent(filePathOrUrl)}`, {
      method: 'DELETE',
      requireAuth: true,
    });
  } catch (error) {
    console.warn('Storage delete warning:', error);
  }
}

/**
 * Resolve public URL for a Cloudflare KV storage asset ID or URL.
 */
export async function getFileURL(filePathOrId: string): Promise<string> {
  if (!filePathOrId) return '';
  if (filePathOrId.startsWith('http://') || filePathOrId.startsWith('https://')) {
    return filePathOrId;
  }
  return `${getCloudflareApiBase()}/api/storage/${encodeURIComponent(filePathOrId)}`;
}
