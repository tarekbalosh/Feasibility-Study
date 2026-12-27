import type { NextApiRequest, NextApiResponse } from 'next';
import { ADMIN_COOKIE, clearAdminSessionCookie, getBackendBaseUrl, verifyAdminSession } from '@/lib/adminSession';

// وكيل طلبات لوحة الإدارة إلى خادم Express.
// يتحقق أولاً من كعكة الجلسة الموقّعة، ثم يمرّر هوية المسؤول ليتحقق الخادم من صلاحياته.

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // 1. التحقق من جلسة الإدارة الموقّعة
  const session = verifyAdminSession(req.cookies?.[ADMIN_COOKIE]);
  if (!session) {
    return res.status(401).json({ message: 'غير مصرح بالدخول' });
  }

  // 2. تجهيز الطلب للخادم الخلفي
  const { path } = req.query;
  const pathString = Array.isArray(path) ? path.join('/') : path;
  const backendBaseUrl = getBackendBaseUrl();

  // تمرير معاملات الاستعلام (باستثناء path)
  const queryParams = new URLSearchParams();
  for (const [key, value] of Object.entries(req.query)) {
    if (key !== 'path') {
      if (Array.isArray(value)) {
        value.forEach((v) => queryParams.append(key, v));
      } else if (value) {
        queryParams.append(key, value);
      }
    }
  }

  const queryString = queryParams.toString();
  const url = `${backendBaseUrl}/admin/${pathString}${queryString ? `?${queryString}` : ''}`;

  // 3. السرّ المشترك + هوية المسؤول (يحمّل الخادم صلاحياته من قاعدة البيانات)
  const headers = new Headers();
  headers.append('x-admin-secret', process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD || '');
  if (session.t === 'user') {
    headers.append('x-admin-user-id', session.uid);
  }

  if (req.headers['content-type']) {
    headers.append('content-type', req.headers['content-type']);
  }

  try {
    const backendRes = await fetch(url, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body) : undefined,
    });

    // إذا أبطل الخادم جلسة المسؤول (أُزيل أو أُوقف)، امسح كعكة الجلسة فوراً
    if (backendRes.status === 401 && session.t === 'user') {
      res.setHeader('Set-Cookie', clearAdminSessionCookie());
    }

    const data = await backendRes.text();

    res.status(backendRes.status);

    const contentType = backendRes.headers.get('content-type');
    if (contentType) {
      res.setHeader('content-type', contentType);
    }

    try {
      res.json(JSON.parse(data));
    } catch {
      res.send(data);
    }
  } catch (error) {
    console.error('Admin proxy error:', error);
    res.status(500).json({ message: 'خطأ في الاتصال بالخادم.' });
  }
}
