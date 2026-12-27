import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import * as platformAdminController from "../controllers/platformAdminController";

const router = Router();

// هل المستخدم الحالي مسؤول للمنصة؟ (لإظهار زر «الانتقال إلى لوحة تحكم المنصة»)
router.get("/me", authMiddleware, platformAdminController.getMyPlatformAccess);

export default router;

