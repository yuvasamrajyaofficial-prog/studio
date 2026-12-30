export interface Scripture {
  id: string;
  title: {
    en: string;
    kn?: string;
    sa?: string;
    hi?: string;
    [key: string]: string | undefined;
  };
  slug: string;
  description: {
    en: string;
    kn?: string;
    hi?: string;
    [key: string]: string | undefined;
  };
  author?: string;
  coverImage?: string;
  languages: string[]; // e.g. ["kn", "en", "hi", "sa"]
  tags?: string[];
  tradition?: string;
  yuga?: string;
  verses?: number;
  totalChapters?: number;
  pdfCount?: number;
  filmCount?: number;
  filmDurationSeconds?: number;
  originCountry?: string;
  eraLabel?: string;
  estimatedReadMinutes?: number;
  sourceLicense?: string;
  sourceUrl?: string;
  isPublished?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export type FilmProvider = 'youtube' | 'r2' | 'stream';
export type FilmAspectRatio = '16:9' | '9:16';
export type FilmLanguage = 'en' | 'hi' | 'kn' | 'sa';

export interface BookFilm {
  id: string;
  scriptureId: string;
  chapterId?: string;
  title: string;
  synopsis: string;
  durationSeconds: number;
  aspectRatio: FilmAspectRatio;
  videoUrl: string;
  videoProvider: FilmProvider;
  thumbnailUrl?: string;
  captionsVttUrl?: string;
  keyTakeaways: string[];
  language: FilmLanguage;
  isPublished: boolean;
  orderIndex: number;
  scriptureTitle?: string;
  originCountry?: string;
  tradition?: string;
  estimatedReadMinutes?: number;
  scriptureCoverImage?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WatchProgressItem {
  filmId: string;
  positionSeconds: number;
  completed: boolean;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  scriptureId: string;
  number: number;
  title: {
    en: string;
    kn?: string;
    sa?: string;
    hi?: string;
    [key: string]: string | undefined;
  };
  summary?: {
    en: string;
    kn?: string;
    hi?: string;
    [key: string]: string | undefined;
  };
  versesCount: number;
  order: number;
  createdAt?: any;
}

export interface Verse {
  id: string;
  scriptureId: string;
  chapterId: string;
  number: number;
  text: {
    original: string; // Sanskrit/Source (Devanagari or Kannada script)
    transliteration?: string;
    [key: string]: string | undefined;
  };
  translations: {
    en: string;
    kn?: string;
    hi?: string;
    [key: string]: string | undefined;
  };
  meaning?: string;
  wordByWord?: Record<string, string>;
  audioUrl?: string;
  commentary?: {
    en?: string;
    kn?: string;
    hi?: string;
    sa?: string;
    [key: string]: string | undefined;
  };
  createdAt?: any;
}
