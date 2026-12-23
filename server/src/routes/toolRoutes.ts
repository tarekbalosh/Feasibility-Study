import { Router, Request, Response, NextFunction } from "express";
import { getAllToolsFromDb, getEnabledToolsFromDb } from "../services/toolService";

const router = Router();

/**
 * GET /api/tools
 * قائمة الأدوات المفعّلة للمستخدمين العاديين،
 * وعند تمرير ?includeDisabled=1 تُعاد كل الأدوات مع حقل isEnabled
 * لتظهر الأدوات المعطّلة من لوحة الأدمن بشارة «غير متاحة» دون إتاحة الدخول إليها.
 */
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const includeDisabled = req.query.includeDisabled === "1" || req.query.includeDisabled === "true";
    const tools = includeDisabled
      ? await getAllToolsFromDb()
      : await getEnabledToolsFromDb();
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
