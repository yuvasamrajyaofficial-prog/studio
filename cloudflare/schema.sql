-- MALOLA Cloudflare D1 Schema (Migrated from Firestore collections)
-- Keeps Firebase Auth (uid = Firebase Auth UID)

CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  bio TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  is_admin INTEGER NOT NULL DEFAULT 0,
  is_creator INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  karma_points INTEGER NOT NULL DEFAULT 0,
  karma_level INTEGER NOT NULL DEFAULT 1,
  karma_glow_color TEXT NOT NULL DEFAULT '#4ECDC4',
  karma_activities_json TEXT DEFAULT '[]',
  cultural_context_json TEXT DEFAULT '{}',
  registration_json TEXT DEFAULT '{}',
  soul_id_json TEXT,
  soul_short_id TEXT,
  stats_json TEXT DEFAULT '{}',
  preferences_json TEXT DEFAULT '{}',
  settings_json TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_soul_short_id ON users(soul_short_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS scriptures (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title_json TEXT NOT NULL,
  description_json TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Vedas',
  tradition TEXT NOT NULL DEFAULT 'Hinduism',
  yuga TEXT NOT NULL DEFAULT 'Timeless',
  author TEXT,
  cover_image TEXT,
  languages_json TEXT NOT NULL DEFAULT '["en","sa"]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  total_chapters INTEGER NOT NULL DEFAULT 0,
  total_verses INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_scriptures_category ON scriptures(category);
CREATE INDEX IF NOT EXISTS idx_scriptures_yuga ON scriptures(yuga);

CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  scripture_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  slug TEXT NOT NULL,
  title_json TEXT NOT NULL,
  summary_json TEXT DEFAULT '{}',
  verses_count INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (scripture_id) REFERENCES scriptures(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_chapters_scripture ON chapters(scripture_id, number);

CREATE TABLE IF NOT EXISTS verses (
  id TEXT PRIMARY KEY,
  scripture_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  text_json TEXT NOT NULL,
  transliteration TEXT,
  translations_json TEXT NOT NULL,
  meaning TEXT,
  commentary_json TEXT DEFAULT '{}',
  word_by_word_json TEXT DEFAULT '{}',
  audio_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (scripture_id) REFERENCES scriptures(id) ON DELETE CASCADE,
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_verses_chapter ON verses(chapter_id, number);

CREATE TABLE IF NOT EXISTS blogs (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  cover_image TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT 'MALOLA',
  tags_json TEXT NOT NULL DEFAULT '[]',
  published INTEGER NOT NULL DEFAULT 0,
  scripture_id TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  format TEXT NOT NULL DEFAULT 'markdown',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_blogs_published ON blogs(published, created_at);
CREATE INDEX IF NOT EXISTS idx_blogs_scripture ON blogs(scripture_id, order_index);

CREATE TABLE IF NOT EXISTS wisdom (
  id TEXT PRIMARY KEY,
  quote TEXT NOT NULL,
  author TEXT,
  source TEXT,
  sadhana TEXT,
  publish_date TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_wisdom_date ON wisdom(publish_date, published);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_photo TEXT,
  content TEXT NOT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);

CREATE TABLE IF NOT EXISTS post_likes (
  user_id TEXT NOT NULL,
  post_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, post_id),
  FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  content_id TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'post',
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_photo TEXT,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_comments_content ON comments(content_type, content_id, created_at);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  post_id TEXT,
  content TEXT NOT NULL,
  author_name TEXT NOT NULL,
  reported_by TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);

CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  scripture_id TEXT,
  storage_path TEXT,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_media_scripture ON media(scripture_id, order_index);

CREATE TABLE IF NOT EXISTS ai_chats (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'gemini',
  title TEXT NOT NULL DEFAULT 'New Conversation',
  preview TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ai_chats_user ON ai_chats(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_messages (
  id TEXT PRIMARY KEY,
  chat_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  feedback TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (chat_id) REFERENCES ai_chats(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_chat ON ai_messages(chat_id, created_at ASC);

CREATE TABLE IF NOT EXISTS user_ai_settings (
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  encrypted_api_key TEXT NOT NULL,
  is_valid INTEGER NOT NULL DEFAULT 1,
  last_tested TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, provider)
);

CREATE TABLE IF NOT EXISTS system_config (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
