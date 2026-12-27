import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import { getAllToolsFromDb, setToolEnabled } from "../services/toolService";
import { isOwnerEmail } from "../services/platformAdminService";

const getPagination = (req: Request) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const skip = (page - 1) * limit;
  return { skip, take: limit, page, limit };
};

const createAuditLog = async (adminId: string, action: string, targetType: string, targetId: string | null = null, metadata: any = null) => {
  await prisma.auditLog.create({
    data: {
      adminId,
      action,
      targetType,
      targetId,
      metadata: metadata ? JSON.stringify(metadata) : null,
    },
  });
};

export const getOverview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const [
      totalUsers,
      totalWorkspaces,
      totalProjects,
      totalToolRuns,
      successfulPayments,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.workspace.count(),
      prisma.project.count(),
      prisma.toolRun.count(),
      prisma.payment.aggregate({
        _sum: { amount: true },
        where: { status: "paid" }, // Assuming 'paid' is the success status
      }),
    ]);

    res.json({
      success: true,
      data: {
        totalUsers,
        totalWorkspaces,
        totalProjects,
        totalToolRuns,
        revenue: successfulPayments._sum.amount || 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const search = req.query.search as string;

    const where = search ? {
      OR: [
        { name: { contains: search, mode: "insensitive" as const } },
        { email: { contains: search, mode: "insensitive" as const } },
      ],
    } : {};

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          subscriptionTier: true,
          createdAt: true,
          _count: {
            select: {
              ownedWorkspaces: true,
              projects: true,
              toolRuns: true,
            }
          }
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.count({ where }),
    ]);

    res.json({
      success: true,
      data: users,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getUserById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        subscriptionTier: true,
        isVerified: true,
        createdAt: true,
        userLimit: true,
        _count: {
          select: {
            ownedWorkspaces: true,
            projects: true,
            toolRuns: true,
            payments: true,
          }
        }
      },
    });

    if (!user) {
      throw ApiError.notFound("المستخدم غير موجود.");
    }

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

export const updateUserStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["active", "suspended"].includes(status)) {
      throw ApiError.badRequest("حالة غير صالحة.");
    }

    if (status === "suspended") {
      if (req.admin?.id === id) {
        throw ApiError.accessDenied("لا يمكنك إيقاف حسابك الشخصي.");
      }
      const existingTarget = await prisma.user.findUnique({
        where: { id },
        select: { email: true, platformAdmin: { select: { role: true, isActive: true } } },
      });
      if (!existingTarget) {
        throw ApiError.notFound("المستخدم غير موجود.");
      }
      if (isOwnerEmail(existingTarget.email)) {
        throw ApiError.accessDenied("لا يمكن إيقاف حساب مالك المنصة.");
      }
      if (
        existingTarget.platformAdmin?.isActive &&
        existingTarget.platformAdmin.role === "super_admin" &&
        req.admin?.role !== "super_admin"
      ) {
        throw ApiError.accessDenied("لا يمكنك إيقاف حساب مسؤول أعلى.");
      }
    }

    const user = await prisma.user.update({
      where: { id },
      data: { status },
      select: { id: true, name: true, status: true },
    });

    await createAuditLog(req.admin?.id ?? "SYSTEM_ADMIN", "UPDATE_USER_STATUS", "User", id, { status });

    res.json({ success: true, data: user, message: "تم تحديث حالة المستخدم بنجاح." });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaces = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const search = req.query.search as string;

    const where = search ? {
      name: { contains: search, mode: "insensitive" as const },
    } : {};

    const [workspaces, total] = await Promise.all([
      prisma.workspace.findMany({
        where,
        skip,
        take,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { members: true, toolRuns: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.workspace.count({ where }),
    ]);

    res.json({
      success: true,
      data: workspaces,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getWorkspaceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const workspace = await prisma.workspace.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        members: {
          include: { user: { select: { id: true, name: true, email: true } } }
        },
        _count: { select: { toolRuns: true } },
      },
    });

    if (!workspace) {
      throw ApiError.notFound("مساحة العمل غير موجودة.");
    }

    res.json({ success: true, data: workspace });
  } catch (error) {
    next(error);
  }
};

export const getProjects = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        skip,
        take,
        select: {
          id: true,
          name: true,
          industry: true,
          location: true,
          targetCapital: true,
          currency: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.project.count(),
    ]);

    res.json({
      success: true,
      data: projects,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getTools = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Group tool runs by toolSlug to get aggregate usage statistics
    const [tools, toolStats] = await Promise.all([
      getAllToolsFromDb(true),
      prisma.toolRun.groupBy({
        by: ["toolSlug"],
        _count: { id: true },
        _min: { createdAt: true },
        _max: { createdAt: true },
      }),
    ]);

    const statsMap = new Map(toolStats.map((s) => [s.toolSlug, s]));
    const enrichedTools = tools.map((t) => {
      const stat = statsMap.get(t.slug);
      return {
        ...t,
        usageCount: stat?._count?.id || 0,
        firstUsedAt: stat?._min?.createdAt || null,
        lastUsedAt: stat?._max?.createdAt || null,
      };
    });

    res.json({ success: true, data: toolStats, tools: enrichedTools });
  } catch (error) {
    next(error);
  }
};

export const updateToolStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { slug } = req.params;
    const { isEnabled } = req.body;

    if (typeof isEnabled !== "boolean") {
      throw ApiError.badRequest("قيمة isEnabled يجب أن تكون boolean.");
    }

    const result = await setToolEnabled(slug, isEnabled, req.admin?.id ?? "SYSTEM_ADMIN");
    if (!result) {
      throw ApiError.notFound("الأداة غير موجودة.");
    }

    const { previous, updated } = result;
    const action = isEnabled ? "TOOL_ENABLED" : "TOOL_DISABLED";

    await createAuditLog(req.admin?.id ?? "SYSTEM_ADMIN", action, "TOOL", updated.slug, {
      toolSlug: updated.slug,
      toolName: updated.name,
      from: previous.isEnabled ? "مفعّلة" : "معطّلة",
      to: updated.isEnabled ? "مفعّلة" : "معطّلة",
      updatedAt: updated.updatedAt.toISOString(),
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const getToolRuns = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const rawSource =
      typeof req.query.source === "string"
        ? req.query.source.trim().toLowerCase()
        : typeof req.query.tool === "string"
          ? req.query.tool.trim().toLowerCase()
          : "";

    const where =
      !rawSource || rawSource === "all"
        ? {}
        : rawSource === "management" || rawSource === "kpi"
          ? { swotCustomGoals: { some: { sourceType: rawSource } } }
          : {
            OR: [
              { toolSlug: rawSource },
              { swotCustomGoals: { some: { sourceType: "tool", toolSlug: rawSource } } },
            ],
          };

    const [runs, total] = await Promise.all([
      prisma.toolRun.findMany({
        where,
        skip,
        take,
        select: {
          id: true,
          toolSlug: true,
          title: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
          workspace: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.toolRun.count({ where }),
    ]);

    res.json({
      success: true,
      data: runs,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getPayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        skip,
        take,
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.payment.count(),
    ]);

    res.json({
      success: true,
      data: payments,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const getLimits = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const [limits, total] = await Promise.all([
      prisma.userLimit.findMany({
        skip,
        take,
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { resetAt: "asc" },
      }),
      prisma.userLimit.count(),
    ]);

    res.json({
      success: true,
      data: limits,
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const updateUserLimit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { userId } = req.params;
    const { generationsLimit, generationsUsed } = req.body;
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    const limit = await prisma.userLimit.upsert({
      where: { userId },
      update: {
        generationsLimit: generationsLimit !== undefined ? generationsLimit : undefined,
        generationsUsed: generationsUsed !== undefined ? generationsUsed : undefined,
      },
      create: {
        userId,
        generationsLimit: generationsLimit !== undefined ? generationsLimit : -1,
        generationsUsed: generationsUsed !== undefined ? generationsUsed : 0,
        resetAt: nextMonth,
      },
    });

    await createAuditLog(req.admin?.id ?? "SYSTEM_ADMIN", "UPDATE_USER_LIMIT", "UserLimit", userId, { generationsLimit, generationsUsed });

    res.json({ success: true, data: limit, message: "تم تحديث حدود المستخدم بنجاح." });
  } catch (error) {
    next(error);
  }
};

export const getAuditLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.count(),
    ]);

    // إرفاق اسم المسؤول المنفِّذ لكل سجل
    const adminIds = Array.from(new Set(logs.map((l) => l.adminId).filter((id) => id !== "SYSTEM_ADMIN")));
    const admins = adminIds.length
      ? await prisma.user.findMany({ where: { id: { in: adminIds } }, select: { id: true, name: true, email: true } })
      : [];
    const adminMap = new Map(admins.map((a) => [a.id, a]));

    res.json({
      success: true,
      data: logs.map((l) => ({
        ...l,
        adminName: l.adminId === "SYSTEM_ADMIN" ? "مدير النظام" : adminMap.get(l.adminId)?.name ?? l.adminId,
        adminEmail: adminMap.get(l.adminId)?.email ?? null,
      })),
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

// ——————————————————————————————————————————————
// 8. تقييمات ومقترحات العملاء (Platform Feedback)
// ——————————————————————————————————————————————
const VALID_FEEDBACK_STATUSES = ["new", "reviewed", "planned", "resolved"] as const;

export const getFeedbacks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { skip, take, page, limit } = getPagination(req);
    const ratingParam = req.query.rating ? parseInt(req.query.rating as string, 10) : undefined;
    const category = typeof req.query.category === "string" && req.query.category.trim() ? req.query.category.trim() : undefined;
    const status = typeof req.query.status === "string" && req.query.status.trim() ? req.query.status.trim() : undefined;
    const search = typeof req.query.search === "string" && req.query.search.trim() ? req.query.search.trim() : undefined;

    const where: any = {};
    if (ratingParam && ratingParam >= 1 && ratingParam <= 5) where.rating = ratingParam;
    if (category) where.category = category;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { comment: { contains: search, mode: "insensitive" } },
        { suggestions: { contains: search, mode: "insensitive" } },
        { user: { name: { contains: search, mode: "insensitive" } } },
        { user: { email: { contains: search, mode: "insensitive" } } },
        { workspace: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    const [feedbacks, total, allStats, newCount] = await Promise.all([
      prisma.platformFeedback.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, name: true, email: true } },
          workspace: { select: { id: true, name: true } },
        },
      }),
      prisma.platformFeedback.count({ where }),
      prisma.platformFeedback.aggregate({
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.platformFeedback.count({ where: { status: "new" } }),
    ]);

    res.json({
      success: true,
      data: feedbacks,
      summary: {
        totalAll: allStats._count._all,
        averageRating: allStats._avg.rating ? Number(allStats._avg.rating.toFixed(1)) : 0,
        newCount,
      },
      pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const updateFeedbackStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !(VALID_FEEDBACK_STATUSES as readonly string[]).includes(status)) {
      res.status(400).json({ success: false, message: "حالة التقييم غير صالحة." });
      return;
    }

    const updated = await prisma.platformFeedback.update({
      where: { id },
      data: { status },
      include: {
        user: { select: { id: true, name: true, email: true } },
        workspace: { select: { id: true, name: true } },
      },
    });

    await createAuditLog(req.admin?.id ?? "SYSTEM_ADMIN", "UPDATE_FEEDBACK_STATUS", "PlatformFeedback", id, { status });

    res.json({ success: true, data: updated, message: "تم تحديث حالة التقييم بنجاح." });
  } catch (error) {
    next(error);
  }
};

export const deleteFeedback = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.platformFeedback.delete({ where: { id } });
    await createAuditLog(req.admin?.id ?? "SYSTEM_ADMIN", "DELETE_FEEDBACK", "PlatformFeedback", id);
    res.json({ success: true, message: "تم حذف التقييم بنجاح." });
  } catch (error) {
    next(error);
  }
};
