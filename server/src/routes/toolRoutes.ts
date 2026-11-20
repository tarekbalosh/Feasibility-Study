import { Router, Request, Response, NextFunction } from "express";
import { getEnabledToolsFromDb } from "../services/toolService";

const router = Router();

/**
 * GET /api/tools
 * قائمة الأدوات المفعّلة فقط للمستخدمين العاديين
 */
router.get("/", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const tools = await getEnabledToolsFromDb();
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      success: true,
      data: tools.map((t) => ({
        slug: t.slug,
        name: t.name,
        description: t.description,
        isEnabled: t.isEnabled,
        accessLevel: t.accessLevel,
        comingSoon: t.comingSoon,
        updatedAt: t.updatedAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
