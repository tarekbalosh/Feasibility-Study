import crypto from 'crypto';

/**
 * جلسة لوحة تحكم المنصة (خادم فقط).
 * الكعكة موقّعة بـ HMAC فلا يمكن تزويرها من المتصفح، وتحمل نوع الجلسة:
 *  - pwd  : دخول بكلمة مرور الطوارئ (ADMIN_PASSWORD) — صلاحيات كاملة.
 *  - user : دخول من حساب مستخدم مسؤول — تُحمَّل صلاحياته من قاعدة البيانات في كل طلب.
 */
export const ADMIN_COOKIE = 'admin_session';

export type AdminSession =
  | { t: 'pwd'; exp: number }
  | { t: 'user'; uid: string; exp: number };

const getSecret = (): string => {
  const secret = process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD;
  if (!secret) throw new Error('ADMIN_SESSION_SECRET / ADMIN_PASSWORD is not configured');
  return secret;
};

const sign = (payload: string) =>
  crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');

export function createAdminSessionCookie(
  session: { t: 'pwd' } | { t: 'user'; uid: string },
  maxAgeSeconds: number
): string {
  const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
  const payload = Buffer.from(JSON.stringify({ ...session, exp })).toString('base64url');
  const value = `${payload}.${sign(payload)}`;
  const isProd = process.env.NODE_ENV === 'production';
  return `${ADMIN_COOKIE}=${value}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${isProd ? '; Secure' : ''}`;
}

export function clearAdminSessionCookie(): string {
  const isProd = process.env.NODE_ENV === 'production';
  return `${ADMIN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${isProd ? '; Secure' : ''}`;
}

export function verifyAdminSession(value: string | undefined | null): AdminSession | null {
  if (!value || typeof value !== 'string') return null;
  const [payload, signature] = value.split('.');
  if (!payload || !signature) return null;

  let expected: string;
  try {
    expected = sign(payload);
  } catch {
    return null;
  }
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data?.exp !== 'number' || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (data.t === 'pwd') return { t: 'pwd', exp: data.exp };
    if (data.t === 'user' && typeof data.uid === 'string' && data.uid) {
      return { t: 'user', uid: data.uid, exp: data.exp };
    }
    return null;
  } catch {
    return null;
  }
}

export function safeCompare(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** عنوان واجهة Express الخلفية (مطلق) */
export function getBackendBaseUrl(): string {
  const explicit = process.env.BACKEND_API_URL?.trim();
  const publicUrl = (process.env.NEXT_PUBLIC_API_BASE_URL || '').trim();

  const ensureApiSuffix = (url: string) => {
    const clean = url.replace(/\/+$/, '');
    return /^https?:\/\//i.test(clean) && !clean.endsWith('/api') ? `${clean}/api` : clean;
  };

  if (explicit) return ensureApiSuffix(explicit);
  if (!/^https?:\/\//i.test(publicUrl)) {
    return process.env.NODE_ENV === 'production'
      ? 'https://entrplan-rygp.onrender.com/api'
      : 'http://localhost:8080/api';
  }
  let sanitized = publicUrl.replace(/\/+$/, '');
  if (sanitized.includes('vercel.app') && !sanitized.includes('/api')) {
    sanitized = 'https://entrplan-rygp.onrender.com/api';
  }
  return ensureApiSuffix(sanitized);
}

