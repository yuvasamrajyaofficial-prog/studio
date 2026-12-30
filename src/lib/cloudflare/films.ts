import { cfFetch } from '@/lib/cloudflare/client';
import type {
  BookFilm,
  FilmAspectRatio,
  FilmLanguage,
  FilmProvider,
  WatchProgressItem,
} from '@/types/scripture';

export const FILM_LANGUAGE_LABELS: Record<FilmLanguage, string> = {
  en: 'English',
  hi: 'हिन्दी (Hindi)',
  kn: 'ಕನ್ನಡ (Kannada)',
  sa: 'संस्कृतम् (Sanskrit)',
};

export function formatDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return '3m';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

export function formatReadMinutes(minutes?: number): string {
  if (!minutes || minutes <= 0) return '';
  if (minutes < 60) return `${minutes} min read`;
  const hrs = Math.round((minutes / 60) * 10) / 10;
  return `${hrs}h read`;
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return parsed.pathname.slice(1).split('/')[0] || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function getFilmThumbnail(film: Pick<BookFilm, 'thumbnailUrl' | 'videoUrl' | 'videoProvider' | 'scriptureCoverImage'>): string | null {
  if (film.thumbnailUrl) return film.thumbnailUrl;
  if (film.videoProvider === 'youtube') {
    const id = extractYouTubeVideoId(film.videoUrl);
    if (id) return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  return film.scriptureCoverImage || null;
}

export async function getFilms(options: {
  scriptureId?: string;
  language?: FilmLanguage;
  originCountry?: string;
  includeAll?: boolean;
} = {}): Promise<BookFilm[]> {
  const params = new URLSearchParams();
  if (options.scriptureId) params.set('scriptureId', options.scriptureId);
  if (options.language) params.set('language', options.language);
  if (options.originCountry) params.set('originCountry', options.originCountry);
  if (options.includeAll) params.set('all', '1');
  const qs = params.toString();
  const res = await cfFetch<{ films: BookFilm[] }>(`/api/films${qs ? `?${qs}` : ''}`, {
    requireAuth: Boolean(options.includeAll),
    cache: options.includeAll ? 'no-store' : undefined,
  });
  return res.films || [];
}

export interface CreateFilmInput {
  scriptureId: string;
  chapterId?: string;
  title: string;
  synopsis?: string;
  durationSeconds?: number;
  aspectRatio?: FilmAspectRatio;
  videoUrl: string;
  videoProvider: FilmProvider;
  thumbnailUrl?: string;
  captionsVttUrl?: string;
  keyTakeaways?: string[];
  language?: FilmLanguage;
  isPublished?: boolean;
  orderIndex?: number;
}

export async function createFilm(data: CreateFilmInput): Promise<{ id: string; scriptureId: string }> {
  return cfFetch<{ success: boolean; id: string; scriptureId: string }>('/api/films', {
    method: 'POST',
    body: data,
    requireAuth: true,
  });
}

export async function updateFilm(id: string, data: Partial<CreateFilmInput>): Promise<void> {
  await cfFetch(`/api/films/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: data,
    requireAuth: true,
  });
}

export async function deleteFilm(id: string): Promise<void> {
  await cfFetch(`/api/films/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    requireAuth: true,
  });
}

export async function getWatchProgress(filmId?: string): Promise<WatchProgressItem[]> {
  const qs = filmId ? `?filmId=${encodeURIComponent(filmId)}` : '';
  const res = await cfFetch<{ progress: WatchProgressItem[] | WatchProgressItem | null }>(
    `/api/watch-progress${qs}`,
    { requireAuth: true, cache: 'no-store' }
  );
  if (!res.progress) return [];
  return Array.isArray(res.progress) ? res.progress : [res.progress];
}

export async function saveWatchProgress(input: {
  filmId: string;
  positionSeconds: number;
  completed?: boolean;
}): Promise<{ filmId: string; positionSeconds: number; completed: boolean }> {
  return cfFetch<{ success: boolean; filmId: string; positionSeconds: number; completed: boolean }>(
    '/api/watch-progress',
    {
      method: 'PUT',
      body: input,
      requireAuth: true,
    }
  );
}
