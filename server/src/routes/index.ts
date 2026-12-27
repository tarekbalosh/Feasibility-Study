import { Router } from "express";
import authRoutes from "./authRoutes";
import userRoutes from "./userRoutes";
import projectRoutes from "./projectRoutes";
import reportRoutes from "./reportRoutes";
import feasibilityRoutes from "./feasibilityRoutes";
import systemRoutes from "./systemRoutes";
import workspaceRoutes from "./workspaceRoutes";
import inviteRoutes from "./inviteRoutes";
import toolRunRoutes from "./toolRunRoutes";
import swotGoalsRoutes from "./swotGoalsRoutes";
import swotTasksRoutes from "./swotTasksRoutes";
import adminRoutes from "./adminRoutes";
import platformAdminRoutes from "./platformAdminRoutes";
import departmentRoutes from "./departmentRoutes";
import planRoutes from "./planRoutes";
import goalsRoutes from "./goalsRoutes";
import tasksRoutes from "./tasksRoutes";
import orgRoutes from "./orgRoutes";
import pestRoutes from "./pestRoutes";
import porterRoutes from "./porterRoutes";
import chatRoutes from "./chatRoutes";
import toolRoutes from "./toolRoutes";
import feedbackRoutes from "./feedbackRoutes";

const router = Router();

// Mount sub-routes
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/projects", projectRoutes);
router.use("/reports", reportRoutes);
router.use("/feasibility", feasibilityRoutes);
router.use("/workspaces", workspaceRoutes);
router.use("/invites", inviteRoutes);
router.use("/tool-runs", toolRunRoutes);
router.use("/swot-goals", swotGoalsRoutes);
router.use("/swot-tasks", swotTasksRoutes);
router.use("/admin", adminRoutes);
router.use("/platform-admin", platformAdminRoutes);
router.use('/system', systemRoutes);
router.use("/departments", departmentRoutes);
router.use("/plans", planRoutes);
router.use("/goals", goalsRoutes);
router.use("/tasks", tasksRoutes);
router.use("/org", orgRoutes);
router.use("/pest", pestRoutes);
router.use("/tools/pest", pestRoutes);
router.use("/porter", porterRoutes);
router.use("/tools/porter", porterRoutes);
router.use("/tools", toolRoutes);
router.use("/chat", chatRoutes);
router.use("/feedback", feedbackRoutes);

// Health check
router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is running",
    timestamp: new Date().toISOString(),
  });
});

export default router;
