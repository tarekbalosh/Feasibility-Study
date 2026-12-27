import { Router } from "express";
import { adminMiddleware, requirePermission } from "../middleware/adminMiddleware";
import * as adminController from "../controllers/adminController";
import * as platformAdminController from "../controllers/platformAdminController";

const router = Router();

// طبقة الحماية الأولى: السرّ المشترك + تحميل صلاحيات المسؤول من قاعدة البيانات
router.use(adminMiddleware);

// هوية المسؤول الحالي وصلاحياته (متاحة لأي مسؤول)
router.get("/me", platformAdminController.getAdminMe);

// الإحصائيات العامة
router.get("/overview", requirePermission("overview.view"), adminController.getOverview);

// إدارة المستخدمين
router.get("/users", requirePermission("users.view"), adminController.getUsers);
router.get("/users/:id", requirePermission("users.view"), adminController.getUserById);
router.patch("/users/:id/status", requirePermission("users.manage"), adminController.updateUserStatus);

// إدارة مساحات العمل
router.get("/workspaces", requirePermission("workspaces.view"), adminController.getWorkspaces);
router.get("/workspaces/:id", requirePermission("workspaces.view"), adminController.getWorkspaceById);

// إدارة المشاريع
router.get("/projects", requirePermission("projects.view"), adminController.getProjects);

// إدارة الأدوات والنتائج
router.get("/tools", requirePermission("tools.view"), adminController.getTools);
router.patch("/tools/:slug", requirePermission("tools.manage"), adminController.updateToolStatus);
router.get("/tool-runs", requirePermission("tool_runs.view"), adminController.getToolRuns);

// إدارة المدفوعات
router.get("/payments", requirePermission("payments.view"), adminController.getPayments);

// إدارة حدود الاستخدام
router.get("/limits", requirePermission("limits.view"), adminController.getLimits);
router.patch("/limits/:userId", requirePermission("limits.manage"), adminController.updateUserLimit);

// سجلات النظام (Audit Logs)
router.get("/logs", requirePermission("logs.view"), adminController.getAuditLogs);

// تقييمات ومقترحات العملاء (Platform Feedback)
router.get("/feedback", requirePermission("feedback.view"), adminController.getFeedbacks);
router.patch("/feedback/:id/status", requirePermission("feedback.manage"), adminController.updateFeedbackStatus);
router.delete("/feedback/:id", requirePermission("feedback.manage"), adminController.deleteFeedback);

// مسؤولو المنصة وصلاحياتهم
router.get("/admins", requirePermission("admins.manage"), platformAdminController.listPlatformAdmins);
router.post("/admins", requirePermission("admins.manage"), platformAdminController.createPlatformAdmin);
router.patch("/admins/:userId", requirePermission("admins.manage"), platformAdminController.updatePlatformAdmin);
router.delete("/admins/:userId", requirePermission("admins.manage"), platformAdminController.deletePlatformAdmin);

export default router;
