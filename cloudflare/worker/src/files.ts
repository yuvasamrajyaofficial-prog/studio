/**
 * Rules for user-supplied files: which types may be uploaded by whom, magic-byte checks so a
 * declared type can't lie, and the headers used when serving files back.
 *
 * Why it matters: files are served from the API origin. Without these rules anyone could upload
 * an HTML/SVG page and get it hosted (and rendered) on our domain.
 */
import { HttpError } from './utils';

export const MAX_USER_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_ADMIN_UPLOAD_BYTES = 24 * 1024 * 1024; // Cloudflare KV value limit is 25 MiB

/** Folders a regular user may write to. Everything else is admin-only. */
export const USER_UPLOAD_FOLDERS = new Set(['profile-pictures', 'soul-id-cards', 'user-uploads']);

const USER_UPLOAD_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ADMIN_EXTRA_TYPES = new Set(['application/pdf', 'application/epub+zip']);

/** Types we let browsers render inline. SVG and HTML are deliberately absent (they can run script). */
function isInlineSafe(contentType: string): boolean {
  return (
    USER_UPLOAD_TYPES.has(contentType) ||
    contentType === 'image/avif' ||
    ADMIN_EXTRA_TYPES.has(contentType) ||
    /^audio\/[a-z0-9.+-]+$/.test(contentType) ||
    /^video\/[a-z0-9.+-]+$/.test(contentType)
  );
}

export function normalizeContentType(raw: string | null | undefined): string {
  return String(raw || '').split(';')[0].trim().toLowerCase();
}

export function isAllowedUploadType(contentType: string, isAdmin: boolean): boolean {
  if (USER_UPLOAD_TYPES.has(contentType)) return true;
  if (!isAdmin) return false;
  return ADMIN_EXTRA_TYPES.has(contentType) || /^(audio|video)\/[a-z0-9.+-]+$/.test(contentType);
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

/** Checks the file's leading bytes match its declared type (for the types we can identify cheaply). */
export function matchesMagicBytes(contentType: string, head: Uint8Array): boolean {
  switch (contentType) {
    case 'image/png':
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47]);
    case 'image/jpeg':
      return startsWith(head, [0xff, 0xd8, 0xff]);
    case 'image/gif':
      return startsWith(head, [0x47, 0x49, 0x46, 0x38]);
    case 'image/webp':
      return startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8);
    case 'application/pdf':
      return startsWith(head, [0x25, 0x50, 0x44, 0x46]); // %PDF
    case 'application/epub+zip':
      return startsWith(head, [0x50, 0x4b, 0x03, 0x04]); // zip
    default:
      return true; // audio/video: too many containers to check; they are admin-only and never inline-scriptable
  }
}

/** Validates an uploaded file against the upload rules. Throws HttpError on rejection. */
export async function assertUploadAllowed(file: File, isAdmin: boolean, declaredType: string = file.type): Promise<string> {
  const contentType = normalizeContentType(declaredType);
  const maxBytes = isAdmin ? MAX_ADMIN_UPLOAD_BYTES : MAX_USER_UPLOAD_BYTES;
  if (file.size <= 0) throw new HttpError(400, 'Uploaded file is empty', 'BAD_REQUEST');
  if (file.size > maxBytes) {
    throw new HttpError(413, `File exceeds the ${Math.round(maxBytes / (1024 * 1024))} MiB upload limit`);
  }
  if (!isAllowedUploadType(contentType, isAdmin)) {
    throw new HttpError(
      415,
      isAdmin
        ? 'Unsupported file type. Allowed: images, PDF, EPUB, audio, video.'
        : 'Unsupported file type. Allowed: PNG, JPEG, WebP, GIF.'
    );
  }
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (!matchesMagicBytes(contentType, head)) {
    throw new HttpError(415, 'File contents do not match its declared type');
  }
  return contentType;
}

/** Headers for serving a stored file. Anything not on the inline-safe list downloads as an opaque attachment. */
export function servedFileHeaders(rawContentType: string, rawFileName: string): Record<string, string> {
  const contentType = normalizeContentType(rawContentType);
  const inline = isInlineSafe(contentType);
  const fileName = (rawFileName || 'file').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 150);
  return {
    'Content-Type': inline ? contentType : 'application/octet-stream',
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`,
    'X-Content-Type-Options': 'nosniff',
  };
}
