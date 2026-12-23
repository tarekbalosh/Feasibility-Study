import { Router } from "express";
import { body, param, query } from "express-validator";
import * as planController from "../controllers/planController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireWorkspace } from "../middleware/workspaceMiddleware";
import { attachActor } from "../middleware/actorMiddleware";
import { validateRequest } from "../middleware/validateRequest";
import { PLAN_STATUSES, PLAN_ROLES, GOAL_STATUSES, TASK_STATUSES, TASK_PRIORITIES } from "../services/planService";

const router = Router();

router.use(authMiddleware);
router.use(requireWorkspace);
router.use(attachActor);

// الجدول المجمّع لكل الخطط — يُعرّف قبل /:id حتى لا تُفسّر «sheet» معرّفاً
const workspaceSheetQuery = [
  query("planId").optional({ values: "falsy" }).isUUID(),
  query("departmentId").optional({ values: "falsy" }).isUUID(),
  query("status").optional({ values: "falsy" }).isIn(["completed", "overdue", "in_progress", "not_started"]),
  query("importance").optional({ values: "falsy" }).isIn(["normal", "medium", "high"]),
  query("start").optional({ values: "falsy" }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query("end").optional({ values: "falsy" }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query("source").optional({ values: "falsy" }).isString(),
  query("tool").optional({ values: "falsy" }).isString(),
  query("type").optional({ values: "falsy" }).isString(),
  query("page").optional({ values: "falsy" }).isInt({ min: 1 }),
  query("limit").optional({ values: "falsy" }).isInt({ min: 1, max: 100 }),
];
router.get("/sheet", validateRequest(workspaceSheetQuery), planController.getWorkspaceSheet);
router.get("/sheet/export", validateRequest(workspaceSheetQuery), planController.exportWorkspaceSheet);

// Plans
router.get("/", planController.listPlans);

router.get(
  "/:id",
  validateRequest([param("id").isUUID()]),
  planController.getPlan
);

// الجدول الشامل وتصديره — نفس الفلاتر ونفس الصلاحيات
const sheetQuery = [
  param("id").isUUID(),
  query("departmentId").optional({ values: "falsy" }).isUUID(),
  query("status").optional({ values: "falsy" }).isIn(["completed", "overdue", "in_progress", "not_started"]),
  query("importance").optional({ values: "falsy" }).isIn(["normal", "medium", "high"]),
  query("start").optional({ values: "falsy" }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query("end").optional({ values: "falsy" }).matches(/^\d{4}-\d{2}-\d{2}$/),
  query("source").optional({ values: "falsy" }).isString(),
  query("tool").optional({ values: "falsy" }).isString(),
  query("type").optional({ values: "falsy" }).isString(),
];
router.get("/:id/sheet", validateRequest(sheetQuery), planController.getPlanSheet);
router.get("/:id/sheet/export", validateRequest(sheetQuery), planController.exportPlanSheet);

router.post(
  "/",
  validateRequest([
    body("departmentId").isUUID(),
    body("name").trim().isLength({ min: 1, max: 120 }),
    body("description").optional({ values: "falsy" }).isLength({ max: 2000 }),
    body("status").optional().isIn(PLAN_STATUSES),
    body("startDate").optional({ values: "falsy" }).isISO8601(),
    body("endDate").optional({ values: "falsy" }).isISO8601(),
    body("members").optional().isArray(),
    body("goals").optional().isArray(),
  ]),
  planController.createPlan
);

router.put(
  "/:id",
  validateRequest([
    param("id").isUUID(),
    body("departmentId").optional().isUUID(),
    body("name").optional().trim().isLength({ min: 1, max: 120 }),
    body("description").optional({ values: "null" }).isLength({ max: 2000 }),
    body("status").optional().isIn(PLAN_STATUSES),
    body("startDate").optional({ values: "null" }).isISO8601(),
    body("endDate").optional({ values: "null" }).isISO8601(),
    body("members").optional().isArray(),
  ]),
  planController.updatePlan
);

router.delete(
  "/:id",
  validateRequest([param("id").isUUID()]),
  planController.deletePlan
);

// Goals
router.get(
  "/:planId/goals",
  validateRequest([param("planId").isUUID()]),
  planController.listGoals
);

router.post(
  "/:planId/goals",
  validateRequest([
    param("planId").isUUID(),
    body("title").trim().isLength({ min: 1, max: 200 }),
    body("description").optional({ values: "falsy" }).isLength({ max: 1000 }),
    body("weight").optional().isNumeric(),
    body("departmentId").optional({ values: "falsy" }).isUUID(),
    body("startDate").optional({ values: "falsy" }).isISO8601(),
    body("dueDate").optional({ values: "falsy" }).isISO8601(),
    body("status").optional().isIn(GOAL_STATUSES),
    body("sourceRunId").optional({ values: "falsy" }).isUUID(),
    body("sourceType").optional({ values: "falsy" }).isIn(["tool", "management", "kpi", "custom"]),
    body("toolSlug").optional({ values: "falsy" }).isString(),
    body("source").optional({ values: "falsy" }).isString(),
    body("referenceType")
      .optional({ values: "falsy" })
      .isIn(["kpi", "management", "custom", "swot", "pest", "porter", "feasibility-study", "need"]),
    body("referenceDetail").optional({ values: "falsy" }).isLength({ max: 300 }),
  ]),
  planController.createGoal
);

router.put(
  "/:planId/goals/:goalId",
  validateRequest([
    param("planId").isUUID(),
    param("goalId").isUUID(),
    body("title").optional().trim().isLength({ min: 1, max: 200 }),
    body("description").optional({ values: "null" }).isLength({ max: 1000 }),
    body("weight").optional().isNumeric(),
    body("departmentId").optional({ values: "null" }).isUUID(),
    body("startDate").optional({ values: "null" }).isISO8601(),
    body("dueDate").optional({ values: "null" }).isISO8601(),
    body("status").optional().isIn(GOAL_STATUSES),
    body("order").optional().isNumeric(),
    body("sourceType").optional({ values: "null" }).isIn(["tool", "management", "kpi", "custom"]),
    body("toolSlug").optional({ values: "null" }).isString(),
    body("source").optional({ values: "null" }).isString(),
    body("referenceType")
      .optional({ values: "null" })
      .isIn(["kpi", "management", "custom", "swot", "pest", "porter", "feasibility-study", "need"]),
    body("referenceDetail").optional({ values: "null" }).isLength({ max: 300 }),
  ]),
  planController.updateGoal
);

router.delete(
  "/:planId/goals/:goalId",
  validateRequest([param("planId").isUUID(), param("goalId").isUUID()]),
  planController.deleteGoal
);

// Import
router.get(
  "/:planId/import/candidates",
  validateRequest([param("planId").isUUID(), query("runId").isUUID()]),
  planController.getGoalCandidates
);

router.post(
  "/:planId/import",
  validateRequest([
    param("planId").isUUID(),
    body("sourceRunId").optional({ values: "falsy" }).isUUID(),
    body("goals").isArray({ min: 1 }),
  ]),
  planController.importGoals
);

// AI Operational Plan Draft (generate -> review/edit -> apply)
router.post(
  "/:planId/draft/generate",
  validateRequest([
    param("planId").isUUID(),
    body("onlyEmptyGoals").optional().isBoolean(),
    body("availableResources").optional({ values: "falsy" }).isString().isLength({ max: 1000 }),
    body("teamSkills").optional({ values: "falsy" }).isString().isLength({ max: 1000 }),
    body("teamAvailability").optional({ values: "falsy" }).isString().isLength({ max: 1000 }),
  ]),
  planController.generatePlanDraft
);

router.post(
  "/:planId/draft/apply",
  validateRequest([
    param("planId").isUUID(),
    body("tasks").isArray({ min: 1, max: 100 }),
  ]),
  planController.applyPlanDraft
);

// Tasks
router.get(
  "/:planId/tasks",
  validateRequest([param("planId").isUUID()]),
  planController.listTasks
);

router.post(
  "/:planId/tasks",
  validateRequest([
    param("planId").isUUID(),
    body("goalId").optional({ values: "falsy" }).isUUID(),
    body("title").trim().isLength({ min: 1, max: 200 }),
    body("description").optional({ values: "falsy" }).isLength({ max: 2000 }),
    body("assigneeMemberId").optional({ values: "falsy" }).isUUID(),
    body("assigneeName").optional({ values: "falsy" }).isLength({ max: 120 }),
    body("followerMemberId").optional({ values: "falsy" }).isUUID(),
    body("followerName").optional({ values: "falsy" }).isLength({ max: 120 }),
    body("need").optional({ values: "falsy" }).isLength({ max: 300 }),
    body("party").optional({ values: "falsy" }).isLength({ max: 300 }),
    body("dueDate").optional({ values: "falsy" }).isISO8601(),
    body("priority").optional().isIn(TASK_PRIORITIES),
    body("status").optional().isIn(TASK_STATUSES),
    body("progress").optional().isNumeric(),
    body("weight").optional().isNumeric(),
    body("cost").optional().isNumeric(),
  ]),
  planController.createTask
);

router.put(
  "/:planId/tasks/:taskId",
  validateRequest([
    param("planId").isUUID(),
    param("taskId").isUUID(),
    body("goalId").optional({ values: "null" }).isUUID(),
    body("title").optional().trim().isLength({ min: 1, max: 200 }),
    body("description").optional({ values: "null" }).isLength({ max: 2000 }),
    body("assigneeMemberId").optional({ values: "null" }).isUUID(),
    body("assigneeName").optional({ values: "null" }).isLength({ max: 120 }),
    body("followerMemberId").optional({ values: "null" }).isUUID(),
    body("followerName").optional({ values: "null" }).isLength({ max: 120 }),
    body("need").optional({ values: "null" }).isLength({ max: 300 }),
    body("party").optional({ values: "null" }).isLength({ max: 300 }),
    body("dueDate").optional({ values: "null" }).isISO8601(),
    body("priority").optional().isIn(TASK_PRIORITIES),
    body("status").optional().isIn(TASK_STATUSES),
    body("progress").optional().isNumeric(),
    body("weight").optional().isNumeric(),
    body("cost").optional().isNumeric(),
  ]),
  planController.updateTask
);

router.delete(
  "/:planId/tasks/:taskId",
  validateRequest([param("planId").isUUID(), param("taskId").isUUID()]),
  planController.deleteTask
);

export default router;
