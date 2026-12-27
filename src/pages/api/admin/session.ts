import type { NextApiRequest, NextApiResponse } from "next";
import { ADMIN_COOKIE, verifyAdminSession } from "@/lib/adminSession";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ isAdmin: false });
  }
  const session = verifyAdminSession(req.cookies?.[ADMIN_COOKIE]);
  res.setHeader("Cache-Control", "no-store, max-age=0");
  return res.status(200).json({ isAdmin: Boolean(session), type: session?.t ?? null });
}
