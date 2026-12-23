import { Router, Request, Response } from "express";
import { body } from "express-validator";
import { authMiddleware } from "../middleware/authMiddleware";
import { publicFeedbackLimiter } from "../middleware/rateLimiter";
import { validateRequest } from "../middleware/validateRequest";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";

const router = Router();

const VALID_CATEGORIES = ["general", "improvement", "feature", "bug"] as const;

// ——— POST /api/feedback/public ———
// ملاحظات الزوار غير المسجّلين من نافذة نية المغادرة أو الدعوة الخفيفة على الجوال
router.post(
  "/public",
  publicFeedbackLimiter,
  validateRequest([
    body("comment")
      .trim()
      .notEmpty()
      .withMessage("يرجى كتابة ملاحظتك قبل الإرسال.")
      .isLength({ max: 1000 })
      .withMessage("الملاحظة يجب ألا تتجاوز 1000 حرف."),
    body("pagePath")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 200 }),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const comment = String(req.body.comment).trim();
    const pagePath =
      typeof req.body.pagePath === "string"
        ? req.body.pagePath.trim().slice(0, 200) || null
        : null;

    await prisma.platformFeedback.create({
      data: {
        userId: null,
        workspaceId: null,
        rating: null,
        category: "improvement",
        comment,
        suggestions: null,
        pagePath,
      },
    });

    res.status(201).json({
      success: true,
      message: "شكرًا لملاحظتك! تم استلامها بنجاح.",
    });
  })
);

// ——— POST /api/feedback ———
// إرسال تقييم ومقترحات العميل عن المنصة من داخل مساحة العمل
router.post(
  "/",
  authMiddleware,
  validateRequest([
    body("rating")
      .isInt({ min: 1, max: 5 })
      .withMessage("التقييم يجب أن يكون بين 1 و 5 نجوم."),
    body("category")
      .optional({ values: "falsy" })
      .isIn(VALID_CATEGORIES)
      .withMessage("تصنيف الملاحظة غير صالح."),
    body("comment")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 2000 })
      .withMessage("الرأي العام يجب ألا يتجاوز 2000 حرف."),
    body("suggestions")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 2000 })
      .withMessage("المقترحات يجب ألا تتجاوز 2000 حرف."),
    body("pagePath")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 200 }),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user?.userId;
    if (!userId) {
      throw new ApiError(401, "UNAUTHORIZED", "يجب تسجيل الدخول لإرسال التقييم.");
    }

    const rating = Number(req.body.rating);
    const category =
      typeof req.body.category === "string" &&
      (VALID_CATEGORIES as readonly string[]).includes(req.body.category)
        ? req.body.category
        : "general";
    const comment = typeof req.body.comment === "string" ? req.body.comment.trim() || null : null;
    const suggestions =
      typeof req.body.suggestions === "string" ? req.body.suggestions.trim() || null : null;
    const pagePath =
      typeof req.body.pagePath === "string" ? req.body.pagePath.trim().slice(0, 200) || null : null;

    const rawWorkspaceId =
      (typeof req.body.workspaceId === "string" && req.body.workspaceId.trim()) ||
      (typeof req.headers["x-workspace-id"] === "string" &&
        req.headers["x-workspace-id"].trim()) ||
      null;

    // التأكد من وجود مساحة العمل إن تم تمرير معرّفها لتفادي خطأ المفتاح الأجنبي
    let workspaceId: string | null = null;
    if (rawWorkspaceId) {
      const ws = await prisma.workspace.findUnique({
        where: { id: rawWorkspaceId },
        select: { id: true },
      });
      if (ws) workspaceId = ws.id;
    }

    const feedback = await prisma.platformFeedback.create({
      data: {
        userId,
        workspaceId,
        rating,
        category,
        comment,
        suggestions,
        pagePath,
      },
    });

    res.status(201).json({
      success: true,
      message: "شكراً لمشاركتنا رأيك! تم استلام تقييمك بنجاح.",
      data: feedback,
    });
  })
);

export default router;
