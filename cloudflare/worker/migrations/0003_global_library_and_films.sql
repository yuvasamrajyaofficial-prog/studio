-- Global Books Library & AI Short Films Schema
-- Supports public-domain metadata across countries/traditions,
-- multilingual short AI films (English first, then Hindi, Kannada, Sanskrit),
-- and per-user video watch progress.

ALTER TABLE scriptures ADD COLUMN origin_country TEXT NOT NULL DEFAULT 'India';
ALTER TABLE scriptures ADD COLUMN era_label TEXT;
ALTER TABLE scriptures ADD COLUMN estimated_read_minutes INTEGER;
ALTER TABLE scriptures ADD COLUMN source_license TEXT NOT NULL DEFAULT 'Public Domain';
ALTER TABLE scriptures ADD COLUMN source_url TEXT;

CREATE INDEX IF NOT EXISTS idx_scriptures_origin_country ON scriptures(origin_country);

CREATE TABLE IF NOT EXISTS book_films (
  id TEXT PRIMARY KEY,
  scripture_id TEXT NOT NULL,
  chapter_id TEXT,
  title TEXT NOT NULL,
  synopsis TEXT NOT NULL DEFAULT '',
  duration_seconds INTEGER NOT NULL DEFAULT 180,
  aspect_ratio TEXT NOT NULL DEFAULT '16:9',
  video_url TEXT NOT NULL,
  video_provider TEXT NOT NULL DEFAULT 'youtube',
  thumbnail_url TEXT,
  captions_vtt_url TEXT,
  key_takeaways_json TEXT NOT NULL DEFAULT '[]',
  language TEXT NOT NULL DEFAULT 'en',
  is_published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (scripture_id) REFERENCES scriptures(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_book_films_scripture ON book_films(scripture_id, language, is_published, sort_order);
CREATE INDEX IF NOT EXISTS idx_book_films_published ON book_films(is_published, language, created_at DESC);

CREATE TABLE IF NOT EXISTS watch_progress (
  user_id TEXT NOT NULL,
  film_id TEXT NOT NULL,
  position_seconds INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, film_id),
  FOREIGN KEY (film_id) REFERENCES book_films(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_watch_progress_user ON watch_progress(user_id, updated_at DESC);
