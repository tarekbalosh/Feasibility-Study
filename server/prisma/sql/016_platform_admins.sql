-- مسؤولو المنصة (تُطبَّق تلقائياً عبر `prisma db push` عند البناء)
CREATE TABLE IF NOT EXISTS platform_admins (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  role         TEXT NOT NULL DEFAULT 'admin',
  permissions  TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  added_by_id  TEXT,
  created_at   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

