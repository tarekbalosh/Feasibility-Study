import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";
import { PlatformPermission } from "../config/platformPermissions";
import {
  AdminContext,
  hasPermission,
  resolveAdminContext,
  systemAdminContext,
} from "../services/platformAdminService";

declare global {
  namespace Express {
    interface Request {
      admin?: AdminContext;
    }
  }
}

const safeEqual = (a: string, b: string): boolean => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
};

/**
 * Middleware للتحقق من صلاحيات مسؤولي المنصة.
 *
 * 1) السرّ المشترك `x-admin-secret` يثبت أن الطلب قادم من وكيل Next.js الموثوق
 *    (والذي تحقق بدوره من كعكة الجلسة الموقّعة).
 * 2) إن حمل الطلب `x-admin-user-id` فهو جلسة مستخدم مسؤول، وتُحمَّل صلاحياته
 *    من قاعدة البيانات في كل طلب. وإلا فهي جلسة كلمة مرور الطوارئ (صلاحيات كاملة).
 */
export const adminMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const adminSecret = req.headers["x-admin-secret"];
    const expectedSecret = process.env.ADMIN_SECRET || process.env.ADMIN_PASSWORD;

    if (!expectedSecret || expectedSecret.trim() === "") {
      console.error("[ADMIN_AUTH] ADMIN_SECRET and ADMIN_PASSWORD environment variables are missing on the server");
      throw ApiError.internal("لم يتم إعداد كلمة مرور المدير في الخادم.");
    }

    if (typeof adminSecret !== "string" || !safeEqual(adminSecret, expectedSecret)) {
      throw ApiError.accessDenied("غير مصرح بالدخول للوحة الإدارة.");
    }

    const adminUserId = req.headers["x-admin-user-id"];
    if (typeof adminUserId === "string" && adminUserId.trim()) {
      const ctx = await resolveAdminContext(adminUserId.trim());
      if (!ctx) {
        throw ApiError.authExpired("لم تعد تملك صلاحية الوصول إلى لوحة تحكم المنصة.");
      }
      req.admin = ctx;
    } else {
      req.admin = systemAdminContext();
    }

    next();
  } catch (error) {
    next(error);
  }
};

/** يتطلب صلاحية واحدة على الأقل من القائمة */
export const requirePermission =
  (...permissions: PlatformPermission[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (permissions.some((p) => hasPermission(req.admin, p))) {
      next();
      return;
    }
    next(ApiError.accessDenied("ليس لديك صلاحية لتنفيذ هذا الإجراء في لوحة تحكم المنصة."));
  };
