import type { NextApiRequest, NextApiResponse } from 'next';
import { clearAdminSessionCookie } from '@/lib/adminSession';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method Not Allowed' });
  }

  res.setHeader('Set-Cookie', clearAdminSessionCookie());
  return res.status(200).json({ success: true, message: 'تم تسجيل الخروج بنجاح.' });
}
