import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ isAdmin: false });
  }
  const isAdmin = req.cookies?.admin_session === "authenticated";
  res.setHeader("Cache-Control", "no-store, max-age=0");
  return res.status(200).json({ isAdmin });
}
