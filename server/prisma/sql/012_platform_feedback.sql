-- تقييمات ومقترحات العملاء (تُطبَّق تلقائياً عبر `prisma db push` عند البناء)
CREATE TABLE IF NOT EXISTS platform_feedbacks (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE SET NULL,
  rating       INTEGER NOT NULL,
  category     TEXT NOT NULL DEFAULT 'general',
  comment      TEXT,
  suggestions  TEXT,
  page_path    TEXT,
  status       TEXT NOT NULL DEFAULT 'new',
  created_at   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS platform_feedbacks_created_at_idx ON platform_feedbacks (created_at);
CREATE INDEX IF NOT EXISTS platform_feedbacks_rating_idx ON platform_feedbacks (rating);
CREATE INDEX IF NOT EXISTS platform_feedbacks_status_idx ON platform_feedbacks (status);
CREATE INDEX IF NOT EXISTS platform_feedbacks_user_id_idx ON platform_feedbacks (user_id);
