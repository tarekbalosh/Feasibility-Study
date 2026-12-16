-- رموز التحقق OTP (تُطبَّق تلقائياً عبر `prisma db push` عند البناء)
CREATE TABLE IF NOT EXISTS auth_otps (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL,
  purpose         TEXT NOT NULL DEFAULT 'login',
  code_hash       TEXT NOT NULL,
  attempts        INTEGER NOT NULL DEFAULT 0,
  expires_at      TIMESTAMP(3) NOT NULL,
  used_at         TIMESTAMP(3),
  invalidated_at  TIMESTAMP(3),
  deliverable     BOOLEAN NOT NULL DEFAULT TRUE,
  pending_name    TEXT,
  pending_company TEXT,
  ip              TEXT,
  created_at      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS auth_otps_email_created_at_idx ON auth_otps (email, created_at);
CREATE INDEX IF NOT EXISTS auth_otps_ip_created_at_idx ON auth_otps (ip, created_at);
