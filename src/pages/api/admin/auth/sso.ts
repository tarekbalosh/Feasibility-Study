import type { NextApiRequest, NextApiResponse } from 'next';
import { createAdminSessionCookie, getBackendBaseUrl } from '@/lib/adminSession';
import { getFirstPermittedAdminPath } from '@/config/platformPermissions';

/**
 * الانتقال من حساب المستخدم إلى لوحة تحكم المنصة.
 * يتحقق من رمز دخول المستخدم ومن كونه مسؤولاً للمنصة عبر الخادم الخلفي،
 * ثم يُصدر كعكة جلسة إدارة موقّعة مرتبطة بمعرّف المستخدم.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'يجب تسجيل الدخول أولاً.' });
  }

  try {
    const backendRes = await fetch(`${getBackendBaseUrl()}/platform-admin/me`, {
      headers: { Authorization: authHeader },
    });

    if (backendRes.status === 401) {
      return res.status(401).json({ message: 'انتهت الجلسة. يرجى تسجيل الدخول مجدداً.' });
    }

    const body = await backendRes.json().catch(() => null);
    const data = body?.data;

    if (!backendRes.ok || !data?.isPlatformAdmin || typeof data.userId !== 'string') {
      return res.status(403).json({ message: 'ليس لديك صلاحية الوصول إلى لوحة تحكم المنصة.' });
    }

    const maxAge = 60 * 60 * 8; // 8 ساعات
    const redirectTo = getFirstPermittedAdminPath(data.role, data.permissions);
    res.setHeader('Set-Cookie', createAdminSessionCookie({ t: 'user', uid: data.userId }, maxAge));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, redirectTo });
  } catch (error) {
    console.error('Admin SSO error:', error);
    return res.status(502).json({ message: 'تعذّر الاتصال بالخادم. حاول مجدداً.' });
  }
}

