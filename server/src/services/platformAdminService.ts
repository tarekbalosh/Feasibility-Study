import { prisma } from "../config/prisma";
import {
  PLATFORM_PERMISSIONS,
  PlatformPermission,
  PlatformRole,
  normalizePermissions,
} from "../config/platformPermissions";

/** سياق المسؤول الحالي كما يُرفق بالطلب بعد التحقق */
export interface AdminContext {
  /** معرّف المستخدم، أو "SYSTEM_ADMIN" لجلسة كلمة مرور الطوارئ */
  id: string;
  name: string;
  email: string | null;
  role: PlatformRole;
  permissions: PlatformPermission[];
  /** مالك مُعرَّف عبر متغيّر البيئة PLATFORM_OWNER_EMAILS أو جلسة كلمة المرور */
  isOwner: boolean;
}

export const SYSTEM_ADMIN_ID = "SYSTEM_ADMIN";

/** المالكون المُعرَّفون عبر البيئة (قائمة بريد مفصولة بفواصل) — لتهيئة أول مسؤول. */
export const getOwnerEmails = (): string[] =>
  (process.env.PLATFORM_OWNER_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export const isOwnerEmail = (email: string | null | undefined): boolean =>
  Boolean(email) && getOwnerEmails().includes(String(email).toLowerCase());

export const systemAdminContext = (): AdminContext => ({
  id: SYSTEM_ADMIN_ID,
  name: "مدير النظام",
  email: null,
  role: "super_admin",
  permissions: [...PLATFORM_PERMISSIONS],
  isOwner: true,
});

/**
 * يحمّل صلاحيات المستخدم من قاعدة البيانات في كل طلب —
 * فأي سحب أو تعديل للصلاحيات يسري فوراً دون انتظار انتهاء الجلسة.
 * يُرجع null إذا لم يكن المستخدم مسؤولاً فعّالاً للمنصة.
 */
export const resolveAdminContext = async (userId: string): Promise<AdminContext | null> => {
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      status: true,
      platformAdmin: { select: { role: true, permissions: true, isActive: true } },
    },
  });

  if (!user || user.status !== "active") return null;

  if (isOwnerEmail(user.email)) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: "super_admin",
      permissions: [...PLATFORM_PERMISSIONS],
      isOwner: true,
    };
  }

  const admin = user.platformAdmin;
  if (!admin || !admin.isActive) return null;

  const role: PlatformRole = admin.role === "super_admin" ? "super_admin" : "admin";
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role,
    permissions: role === "super_admin" ? [...PLATFORM_PERMISSIONS] : normalizePermissions(admin.permissions),
    isOwner: false,
  };
};

export const hasPermission = (ctx: AdminContext | undefined, permission: PlatformPermission): boolean =>
  Boolean(ctx) && (ctx!.role === "super_admin" || ctx!.permissions.includes(permission));

