import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import {
  PLATFORM_PERMISSIONS,
  PlatformPermission,
  PlatformRole,
  isPlatformRole,
  normalizePermissions,
} from "../config/platformPermissions";
import {
  AdminContext,
  getOwnerEmails,
  isOwnerEmail,
  resolveAdminContext,
} from "../services/platformAdminService";

const audit = (actor: AdminContext, action: string, targetId: string, metadata: Record<string, unknown>) =>
  prisma.auditLog.create({
    data: {
      adminId: actor.id,
      action,
      targetType: "PlatformAdmin",
      targetId,
      metadata: JSON.stringify({ actorName: actor.name, ...metadata }),
    },
  });

const toMeResponse = (ctx: AdminContext) => ({
  id: ctx.id,
  name: ctx.name,
  email: ctx.email,
  role: ctx.role,
  permissions: ctx.permissions,
  isOwner: ctx.isOwner,
});

// ——————————————————————————————————————————————
// للمستخدم العادي (JWT): هل أنا مسؤول للمنصة؟ — يُستخدم لإظهار زر لوحة التحكم
// ——————————————————————————————————————————————
export const getMyPlatformAccess = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const ctx = req.user?.userId ? await resolveAdminContext(req.user.userId) : null;
    res.setHeader("Cache-Control", "no-store");
    res.json({
      success: true,
      data: ctx
        ? { isPlatformAdmin: true, userId: ctx.id, role: ctx.role, permissions: ctx.permissions }
        : { isPlatformAdmin: false, userId: req.user?.userId ?? null, role: null, permissions: [] },
    });
  } catch (error) {
    next(error);
  }
};

// ——————————————————————————————————————————————
// داخل لوحة الإدارة
// ——————————————————————————————————————————————
export const getAdminMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    res.json({ success: true, data: toMeResponse(req.admin!) });
  } catch (error) {
    next(error);
  }
};

export const listPlatformAdmins = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const admins = await prisma.platformAdmin.findMany({
      orderBy: { createdAt: "asc" },
      include: { user: { select: { id: true, name: true, email: true, status: true } } },
    });

    const addedByIds = Array.from(new Set(admins.map((a) => a.addedById).filter(Boolean))) as string[];
    const addedByUsers = addedByIds.length
      ? await prisma.user.findMany({ where: { id: { in: addedByIds } }, select: { id: true, name: true } })
      : [];
    const addedByMap = new Map(addedByUsers.map((u) => [u.id, u.name]));

    const ownerEmails = getOwnerEmails();
    const owners = ownerEmails.length
      ? await prisma.user.findMany({
          where: { email: { in: ownerEmails, mode: "insensitive" } },
          select: { id: true, name: true, email: true, status: true, createdAt: true },
        })
      : [];
    const ownerIds = new Set(owners.map((o) => o.id));

    const data = [
      ...owners.map((o) => ({
        userId: o.id,
        name: o.name,
        email: o.email,
        userStatus: o.status,
        role: "super_admin" as PlatformRole,
        permissions: [...PLATFORM_PERMISSIONS],
        isActive: true,
        isOwner: true,
        addedBy: null,
        createdAt: o.createdAt,
      })),
      ...admins
        .filter((a) => !ownerIds.has(a.userId))
        .map((a) => ({
          userId: a.userId,
          name: a.user.name,
          email: a.user.email,
          userStatus: a.user.status,
          role: (a.role === "super_admin" ? "super_admin" : "admin") as PlatformRole,
          permissions: a.role === "super_admin" ? [...PLATFORM_PERMISSIONS] : normalizePermissions(a.permissions),
          isActive: a.isActive,
          isOwner: false,
          addedBy: a.addedById ? addedByMap.get(a.addedById) ?? (a.addedById === "SYSTEM_ADMIN" ? "مدير النظام" : null) : null,
          createdAt: a.createdAt,
        })),
    ];

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

/**
 * يتحقق من أن المُنفِّذ يستطيع منح هذا الدور وهذه الصلاحيات —
 * يمنع تصعيد الصلاحيات: لا يمنح المسؤول العادي ما لا يملكه، ولا يمنح دور المسؤول الأعلى.
 */
const assertCanGrant = (actor: AdminContext, role: PlatformRole, permissions: PlatformPermission[]) => {
  if (actor.role === "super_admin") return;
  if (role === "super_admin") {
    throw ApiError.accessDenied("منح دور «مسؤول أعلى» متاح للمسؤولين الأعلى فقط.");
  }
  const missing = permissions.filter((p) => !actor.permissions.includes(p));
  if (missing.length) {
    throw ApiError.accessDenied("لا يمكنك منح صلاحيات لا تملكها.");
  }
};

const parseRoleAndPermissions = (body: any, fallbackRole?: PlatformRole) => {
  const role: PlatformRole | undefined =
    body.role === undefined ? fallbackRole : isPlatformRole(body.role) ? body.role : undefined;
  if (!role) throw ApiError.badRequest("الدور غير صالح.");
  const permissions = role === "super_admin" ? [] : normalizePermissions(body.permissions);
  if (role === "admin" && permissions.length === 0) {
    throw ApiError.badRequest("اختر صلاحية واحدة على الأقل للمسؤول.");
  }
  return { role, permissions };
};

/** يرفض التعديل على النفس وعلى المالكين، ويقصر تعديل المسؤول الأعلى على المسؤولين الأعلى */
const assertCanManageTarget = async (actor: AdminContext, targetUserId: string) => {
  if (targetUserId === actor.id) {
    throw ApiError.accessDenied("لا يمكنك تعديل صلاحياتك أو إزالة نفسك.");
  }
  const target = await prisma.platformAdmin.findUnique({
    where: { userId: targetUserId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  if (!target) throw ApiError.notFound("المسؤول غير موجود.");
  if (isOwnerEmail(target.user.email)) {
    throw ApiError.accessDenied("لا يمكن تعديل مالك المنصة من هنا.");
  }
  if (target.role === "super_admin" && actor.role !== "super_admin") {
    throw ApiError.accessDenied("تعديل «المسؤول الأعلى» متاح للمسؤولين الأعلى فقط.");
  }
  return target;
};

export const createPlatformAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const actor = req.admin!;
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw ApiError.badRequest("أدخل بريداً إلكترونياً صالحاً.");
    }

    const { role, permissions } = parseRoleAndPermissions(req.body, "admin");
    assertCanGrant(actor, role, permissions);

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true, name: true, email: true, status: true },
    });
    if (!user) {
      throw ApiError.notFound("لا يوجد حساب مسجّل بهذا البريد. اطلب من الشخص إنشاء حساب في المنصة أولاً.");
    }
    if (user.status !== "active") {
      throw ApiError.badRequest("هذا الحساب موقوف، فعّله أولاً من صفحة المستخدمين.");
    }
    if (user.id === actor.id || isOwnerEmail(user.email)) {
      throw ApiError.badRequest("هذا الحساب يملك صلاحيات المنصة مسبقاً.");
    }

    const existing = await prisma.platformAdmin.findUnique({ where: { userId: user.id } });
    if (existing) {
      throw new ApiError(409, "ALREADY_EXISTS", "هذا المستخدم مُضاف مسبقاً كمسؤول للمنصة.");
    }

    const created = await prisma.platformAdmin.create({
      data: { userId: user.id, role, permissions, isActive: true, addedById: actor.id },
    });

    await audit(actor, "PLATFORM_ADMIN_ADDED", user.id, { email: user.email, name: user.name, role, permissions });

    res.status(201).json({ success: true, data: created, message: "تمت إضافة المسؤول بنجاح." });
  } catch (error) {
    next(error);
  }
};

export const updatePlatformAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const actor = req.admin!;
    const { userId } = req.params;
    const target = await assertCanManageTarget(actor, userId);

    const data: { role?: string; permissions?: string[]; isActive?: boolean } = {};

    if (req.body.role !== undefined || req.body.permissions !== undefined) {
      const { role, permissions } = parseRoleAndPermissions(
        req.body,
        target.role === "super_admin" ? "super_admin" : "admin"
      );
      assertCanGrant(actor, role, permissions);
      data.role = role;
      data.permissions = permissions;
    }

    if (req.body.isActive !== undefined) {
      if (typeof req.body.isActive !== "boolean") throw ApiError.badRequest("قيمة isActive غير صالحة.");
      data.isActive = req.body.isActive;
    }

    if (!Object.keys(data).length) throw ApiError.badRequest("لا توجد تغييرات للحفظ.");

    const updated = await prisma.platformAdmin.update({ where: { userId }, data });

    await audit(actor, "PLATFORM_ADMIN_UPDATED", userId, {
      email: target.user.email,
      name: target.user.name,
      from: { role: target.role, permissions: target.permissions, isActive: target.isActive },
      to: { role: updated.role, permissions: updated.permissions, isActive: updated.isActive },
    });

    res.json({ success: true, data: updated, message: "تم تحديث صلاحيات المسؤول." });
  } catch (error) {
    next(error);
  }
};

export const deletePlatformAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const actor = req.admin!;
    const { userId } = req.params;
    const target = await assertCanManageTarget(actor, userId);

    await prisma.platformAdmin.delete({ where: { userId } });
    await audit(actor, "PLATFORM_ADMIN_REMOVED", userId, {
      email: target.user.email,
      name: target.user.name,
      role: target.role,
    });

    res.json({ success: true, message: "تمت إزالة المسؤول من المنصة." });
  } catch (error) {
    next(error);
  }
};

