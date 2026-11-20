import { Request, Response, NextFunction } from "express";
import { isToolEnabled } from "../services/toolService";

function hasValidAdminSecret(req: Request): boolean {
  const adminSecret = req.headers["x-admin-secret"];
  const expectedSecret = process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD;
  if (!expectedSecret || expectedSecret.trim() === "") return false;
  return typeof adminSecret === "string" && adminSecret === expectedSecret;
}

/**
 * Middleware مركزي للتحقق من أن الأداة مفعّلة في قاعدة البيانات.
 * يرجع 403 برسالة "هذه الأداة غير متاحة حاليًا" عند تعطيلها.
 * يسمح للأدمن بالمعاينة عند تمرير x-admin-secret الصحيح.
 */
export function requireToolEnabled(slug: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (hasValidAdminSecret(req)) {
        next();
        return;
      }

      const enabled = await isToolEnabled(slug);
      if (!enabled) {
        res.status(403).json({
          success: false,
          message: "هذه الأداة غير متاحة حاليًا",
          code: "TOOL_DISABLED",
          slug,
        });
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
