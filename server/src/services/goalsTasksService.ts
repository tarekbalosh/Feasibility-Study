import crypto from "crypto";
import ExcelJS from "exceljs";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import {
  type Actor,
  canUpdateTaskProgress,
  canViewTask,
  getActorIdentifiers,
  getPlanWithAccess,
  getRunWithAccess,
  isTaskAssignee,
  isTaskFollower,
  planListWhere,
  projectListWhere,
} from "./accessService";
import { isOverdue, memberSelect, parseDate, toMember } from "./orgHelpers";
import {
  cleanCustomSourceLabel,
  normalizeGoalSource,
  resolveCanonicalCustomLabel,
} from "./planService";
import { sendTaskAssignedEmail, sendWorkspaceInviteEmail } from "./emailService";
import { SWOT_TASK_TX_OPTIONS, lockGoalAndGetNextTaskIndex } from "./swotTaskIndex";
import {
  queryTaskCountsSql,
  queryTasksPageSql,
  queryTaskFilterMetaSql,
  queryGoalsPageSql,
} from "./goalsTasksSql";

// ——————————————————————————————————————————————
// Types
// ——————————————————————————————————————————————

export interface UnifiedGoalTaskPreview {
  id: string;
  title: string;
  assigneeName: string | null;
  assigneeMemberId: string | null;
  followerName: string | null;
  followerMemberId: string | null;
  importance: "normal" | "medium" | "high";
  status: "not_started" | "in_progress" | "overdue" | "completed";
  progress: number;
  dueDate: string | null;
  weight: number | null;
  cost: number | null;
  currency: string | null;
}

export interface UnifiedGoalItem {
  id: string;
  goalNumber: number;
  title: string;
  description: string | null;
  sourceType: "tool" | "management" | "kpi" | "custom";
  toolSlug: string | null;
  source: string;
  referenceType: string | null;
  referenceDetail: string | null;
  sourceRun: { id: string; title: string; toolSlug: string } | null;
  planId: string;
  planName: string;
  planSourceType: "plan" | "tool";
  departmentId: string | null;
  departmentName: string | null;
  tasksCount: number;
  tasksDone: number;
  progress: number;
  status: "not_started" | "in_progress" | "completed";
  startDate: string | null;
  dueDate: string | null;
  createdAt: string;
  canEdit: boolean;
  canDelete: boolean;
  tasks: UnifiedGoalTaskPreview[];
}

export interface UnifiedPlanOption {
  id: string;
  name: string;
  sourceType: "plan" | "tool";
  toolSlug: string | null;
  departmentId: string | null;
  departmentName: string | null;
  canEditContent: boolean;
  startDate: string | null;
  endDate: string | null;
}

export interface UnifiedTaskItem {
  id: string;
  title: string;
  description: string | null;
  /** null للمهمة المستقلة (غير المرتبطة بهدف) */
  goalId: string | null;
  goalTitle: string | null;
  /** "standalone" للمهمة المستقلة */
  goalSourceType: "tool" | "management" | "kpi" | "custom" | "standalone";
  goalToolSlug: string | null;
  goalSource: string;
  goalReferenceType: string | null;
  goalReferenceDetail: string | null;
  /** null للمهمة المستقلة التي لا تتبع خطة */
  planId: string | null;
  planName: string | null;
  planSourceType: "plan" | "tool" | null;
  /** true عندما لا ترتبط المهمة بأي هدف */
  isStandalone: boolean;
  departmentId: string | null;
  departmentName: string | null;
  assigneeMemberId: string | null;
  assigneeName: string | null;
  followerMemberId: string | null;
  followerName: string | null;
  importance: "normal" | "medium" | "high";
  status: "not_started" | "in_progress" | "overdue" | "completed";
  progress: number;
  dueDate: string | null;
  weight: number | null;
  cost: number | null;
  currency: string | null;
  createdAt: string;
  canEdit: boolean;
  canEditProgress: boolean;
  canDelete: boolean;
  isMine: boolean;
}

export interface GoalQueryFilters {
  q?: string;
  source?: string;
  tool?: string;
  planId?: string;
  departmentId?: string;
  status?: string;
  start?: string;
  end?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface TaskQueryFilters {
  q?: string;
  tab?: "all" | "mine" | "overdue";
  assignee?: string;
  status?: string;
  importance?: string;
  planId?: string;
  goalId?: string;
  /** تصفية حسب نوع الارتباط: مرتبطة بهدف أو مستقلة */
  linkType?: "goal" | "standalone";
  source?: string;
  tool?: string;
  departmentId?: string;
  start?: string;
  end?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export type TaskLinkType = "goal" | "standalone";

/** يقرأ نوع ارتباط المهمة من الطلب. الافتراضي "goal" للتوافق مع العملاء القدامى. */
export function parseTaskLinkType(raw: unknown): TaskLinkType {
  if (raw === undefined || raw === null || raw === "") return "goal";
  if (raw === "goal" || raw === "standalone") return raw;
  throw ApiError.invalidInput("نوع ارتباط المهمة غير صالح. القيم المسموحة: goal أو standalone.");
}

// ——————————————————————————————————————————————
// Normalization Helpers
// ——————————————————————————————————————————————

function normalizeImportance(priority?: string | null): "normal" | "medium" | "high" {
  const p = (priority || "").toLowerCase();
  if (p === "high" || p === "urgent") return "high";
  if (p === "medium") return "medium";
  return "normal";
}

function toBackendPriority(importance?: string | null): "low" | "medium" | "high" {
  const imp = (importance || "").toLowerCase();
  if (imp === "high" || imp === "urgent") return "high";
  if (imp === "medium") return "medium";
  return "low";
}

function computeTaskStatus(rawStatus: string | null | undefined, progress: number, dueDate: Date | null): "not_started" | "in_progress" | "overdue" | "completed" {
  const st = (rawStatus || "").toLowerCase();
  if (st === "done" || st === "completed" || progress >= 100) return "completed";
  if (st === "overdue") return "overdue";
  if (dueDate && isOverdue({ status: st === "completed" ? "done" : st, dueDate })) {
    return "overdue";
  }
  if (st === "in_progress" || st === "review" || progress > 0) return "in_progress";
  return "not_started";
}

function computeGoalProgressAndStatus(
  rawGoalStatus: string | null | undefined,
  tasks: UnifiedGoalTaskPreview[]
): { progress: number; status: "not_started" | "in_progress" | "completed"; tasksDone: number } {
  const tasksDone = tasks.filter((t) => t.status === "completed").length;
  if (tasks.length === 0) {
    const st = (rawGoalStatus || "").toLowerCase();
    if (st === "completed") return { progress: 100, status: "completed", tasksDone: 0 };
    if (st === "in_progress") return { progress: 50, status: "in_progress", tasksDone: 0 };
    return { progress: 0, status: "not_started", tasksDone: 0 };
  }

  let weightedSum = 0;
  let totalWeight = 0;
  for (const t of tasks) {
    const w = t.weight && t.weight > 0 ? t.weight : 0;
    weightedSum += w * t.progress;
    totalWeight += w;
  }

  const progress =
    totalWeight > 0
      ? Math.round(weightedSum / totalWeight)
      : Math.round(tasks.reduce((sum, t) => sum + t.progress, 0) / tasks.length);

  let status: "not_started" | "in_progress" | "completed" = "not_started";
  if (tasksDone === tasks.length || progress >= 100) {
    status = "completed";
  } else if (progress > 0 || tasks.some((t) => t.status === "in_progress" || t.status === "completed" || t.status === "overdue")) {
    status = "in_progress";
  } else if ((rawGoalStatus || "").toLowerCase() === "in_progress") {
    status = "in_progress";
  }

  return { progress, status, tasksDone };
}

function resolveGoalSourceSlug(goal: {
  sourceType?: string | null;
  toolSlug?: string | null;
  referenceType?: string | null;
  sourceRun?: { toolSlug?: string | null } | null;
}): { sourceType: "tool" | "management" | "kpi" | "custom"; toolSlug: string | null; source: string } {
  const rawType = (goal.sourceType || "").toLowerCase();
  const rawRef = (goal.referenceType || "").toLowerCase();
  if (rawType === "custom" || rawRef === "custom") {
    return { sourceType: "custom", toolSlug: null, source: "custom" };
  }
  if (rawType === "management" || rawRef === "management" || rawRef === "need") {
    return { sourceType: "management", toolSlug: null, source: "management" };
  }
  if (rawType === "kpi" || rawRef === "kpi") {
    return { sourceType: "kpi", toolSlug: null, source: "kpi" };
  }
  const slug = (goal.toolSlug || goal.sourceRun?.toolSlug || (rawRef && !["tool", "management", "kpi", "custom", "need"].includes(rawRef) ? rawRef : "") || "swot").toLowerCase();
  return { sourceType: "tool", toolSlug: slug, source: slug };
}

export function sourceLabelAr(source: string): string {
  switch (source.toLowerCase()) {
    case "management":
      return "الإدارة";
    case "kpi":
      return "KPI";
    case "custom":
      return "أخرى / مخصص";
    case "swot":
      return "تحليل SWOT";
    case "pest":
    case "pestel":
      return "تحليل PEST";
    case "porter":
      return "تحليل قوى بورتر";
    case "feasibility-study":
      return "دراسة الجدوى";
    default:
      return source.toUpperCase();
  }
}

/**
 * يعيد قائمة المراجع المخصصة المحفوظة سابقاً داخل مساحة العمل (مُنظّفة ومنزوعة التكرار بدون حساسية لحالة الأحرف).
 * للعضو: محصورة بالمراجع المرتبطة بمهامه فقط.
 */
export async function listCustomGoalSources(actor: Actor): Promise<string[]> {
  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    const actorIds = getActorIdentifiers(actor);
    const rows = await prisma.$queryRawUnsafe<Array<{ label: string }>>(
      `SELECT DISTINCT TRIM(label) AS label FROM (
         SELECT pg.reference_detail AS label
         FROM plan_goals pg
         INNER JOIN plans p ON p.id = pg.plan_id
         WHERE p.workspace_id = $1
           AND LOWER(COALESCE(pg.source_type, '')) = 'custom'
           AND pg.reference_detail IS NOT NULL
           AND TRIM(pg.reference_detail) <> ''
           AND (
             $3::boolean
             OR EXISTS (
               SELECT 1 FROM plan_tasks pt
               WHERE pt.goal_id = pg.id
                 AND (
                   pt.assignee_member_id = $2
                   OR pt.follower_member_id = $2
                   OR (pt.assignee_member_id IS NULL AND LOWER(TRIM(COALESCE(pt.assignee_name, ''))) = ANY($4::text[]))
                   OR (pt.follower_member_id IS NULL AND LOWER(TRIM(COALESCE(pt.follower_name, ''))) = ANY($4::text[]))
                 )
             )
           )
         UNION ALL
         SELECT scg.reference_detail AS label
         FROM swot_custom_goals scg
         INNER JOIN tool_runs tr ON tr.id = scg.swot_analysis_id
         WHERE tr.workspace_id = $1
           AND LOWER(COALESCE(scg.source_type, '')) = 'custom'
           AND scg.reference_detail IS NOT NULL
           AND TRIM(scg.reference_detail) <> ''
           AND (
             $3::boolean
             OR EXISTS (
               SELECT 1 FROM swot_tasks st
               WHERE st.goal_id = scg.id
                 AND (
                   TRIM(COALESCE(st.assignee, '')) = $2
                   OR TRIM(COALESCE(st.follower, '')) = $2
                   OR LOWER(TRIM(COALESCE(st.assignee, ''))) = ANY($4::text[])
                   OR LOWER(TRIM(COALESCE(st.follower, ''))) = ANY($4::text[])
                 )
             )
           )
       ) t`,
      actor.workspaceId,
      actor.memberId,
      actor.isAdmin,
      actorIds
    );
    const map = new Map<string, string>();
    for (const r of rows) {
      const cleaned = cleanCustomSourceLabel(r.label);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!map.has(key)) map.set(key, cleaned);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, "ar"));
  }
  return [];
}

export function goalStatusLabelAr(status: string): string {
  switch (status) {
    case "completed":
      return "مكتمل";
    case "in_progress":
      return "قيد التنفيذ";
    default:
      return "لم يبدأ";
  }
}

export function taskStatusLabelAr(status: string): string {
  switch (status) {
    case "completed":
      return "أُنجزت";
    case "in_progress":
      return "قيد الإنجاز";
    case "overdue":
      return "متأخرة";
    default:
      return "لم تبدأ";
  }
}

export function importanceLabelAr(imp: string): string {
  switch (imp) {
    case "high":
      return "عالية";
    case "medium":
      return "متوسطة";
    default:
      return "عادية";
  }
}

// ——————————————————————————————————————————————
// Core Workspace Loader (Goals + Tasks + Plans)
// ——————————————————————————————————————————————

async function loadWorkspaceGoalsAndTasks(actor: Actor) {
  const [plans, toolRuns, actorUser, actorMember] = await Promise.all([
    prisma.plan.findMany({
      where: actor.isAdmin ? planListWhere(actor) : { workspaceId: actor.workspaceId },
      include: {
        members: { select: { workspaceMemberId: true, role: true } },
        department: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
    prisma.toolRun.findMany({
      where: actor.isAdmin ? projectListWhere(actor) : { workspaceId: actor.workspaceId },
      include: {
        department: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.user.findUnique({
      where: { id: actor.userId },
      select: { id: true, name: true, email: true },
    }),
    prisma.workspaceMember.findUnique({
      where: { id: actor.memberId },
      select: { email: true },
    }),
  ]);

  const enrichedActor: Actor = {
    ...actor,
    userName: actor.userName ?? actorUser?.name ?? null,
    userEmail: actor.userEmail ?? actorUser?.email ?? null,
    memberEmail: actor.memberEmail ?? actorMember?.email ?? null,
  };

  const planIds = plans.map((p) => p.id);
  const planIdSet = new Set(planIds);
  const standaloneRuns = toolRuns.filter((r) => !r.planId || !planIdSet.has(r.planId));
  const standaloneRunIds = standaloneRuns.map((r) => r.id);

  // ملاحظة أداء: لا نجري أي عمليات كتابة أو مزامنة N+1 أثناء طلبات القراءة GET.
  const [allPlanGoals, allPlanTasks, allCustomGoals, allStandaloneTasks] = await Promise.all([
    planIds.length > 0
      ? prisma.planGoal.findMany({
          where: { planId: { in: planIds } },
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          include: {
            sourceRun: { select: { id: true, title: true, toolSlug: true } },
            department: { select: { id: true, name: true } },
          },
        })
      : Promise.resolve([]),
    planIds.length > 0
      ? prisma.planTask.findMany({
          where: { planId: { in: planIds } },
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          include: {
            assignee: { select: memberSelect },
            follower: { select: memberSelect },
          },
        })
      : Promise.resolve([]),
    standaloneRunIds.length > 0
      ? prisma.swotCustomGoal.findMany({
          where: { swotAnalysisId: { in: standaloneRunIds } },
          orderBy: { createdAt: "asc" },
          include: {
            department: { select: { id: true, name: true } },
            tasks: { orderBy: [{ taskIndex: "asc" }, { createdAt: "asc" }] },
          },
        })
      : Promise.resolve([]),
    // المهام المستقلة: بلا خطة وبلا هدف — نطاقها مساحة العمل
    prisma.planTask.findMany({
      where: { workspaceId: actor.workspaceId, planId: null, goalId: null },
      orderBy: [{ createdAt: "asc" }],
      include: {
        assignee: { select: memberSelect },
        follower: { select: memberSelect },
      },
    }),
  ]);

  const planGoalsByPlan = new Map<string, typeof allPlanGoals>();
  for (const g of allPlanGoals) {
    const arr = planGoalsByPlan.get(g.planId) ?? [];
    arr.push(g);
    planGoalsByPlan.set(g.planId, arr);
  }

  const planTasksByGoal = new Map<string, typeof allPlanTasks>();
  for (const t of allPlanTasks) {
    if (!t.goalId) continue;
    const arr = planTasksByGoal.get(t.goalId) ?? [];
    arr.push(t);
    planTasksByGoal.set(t.goalId, arr);
  }

  const customGoalsByRun = new Map<string, typeof allCustomGoals>();
  for (const cg of allCustomGoals) {
    const arr = customGoalsByRun.get(cg.swotAnalysisId) ?? [];
    arr.push(cg);
    customGoalsByRun.set(cg.swotAnalysisId, arr);
  }

  const unifiedPlans: UnifiedPlanOption[] = [];
  const unifiedGoals: UnifiedGoalItem[] = [];
  const unifiedTasks: UnifiedTaskItem[] = [];
  let goalCounter = 1;

  // 1. Formal Plans
  for (const plan of plans) {
    const pGoals = planGoalsByPlan.get(plan.id) ?? [];
    let planHasVisibleTasks = false;

    for (const g of pGoals) {
      const rawGoalTasks = (planTasksByGoal.get(g.id) ?? []).filter((t) =>
        canViewTask(enrichedActor, {
          assigneeMemberId: t.assigneeMemberId,
          assigneeName: t.assigneeName || (t.assignee ? toMember(t.assignee).name : null),
          assigneeEmail: t.assignee?.email ?? null,
          followerMemberId: t.followerMemberId,
          followerName: t.followerName || (t.follower ? toMember(t.follower).name : null),
          followerEmail: t.follower?.email ?? null,
        })
      );

      if (!actor.isAdmin && rawGoalTasks.length === 0) continue;
      if (rawGoalTasks.length > 0) planHasVisibleTasks = true;

      const srcInfo = resolveGoalSourceSlug({
        sourceType: (g as any).sourceType,
        toolSlug: (g as any).toolSlug,
        referenceType: g.referenceType,
        sourceRun: g.sourceRun,
      });

      const effectiveDeptId = g.department?.id ?? g.departmentId ?? plan.department?.id ?? plan.departmentId ?? null;
      const effectiveDeptName = g.department?.name ?? plan.department?.name ?? null;

      const refDetail =
        g.referenceDetail ||
        (srcInfo.sourceType === "management"
          ? effectiveDeptName || "الإدارة"
          : srcInfo.sourceType === "kpi"
            ? g.title
            : srcInfo.sourceType === "custom"
              ? null
              : g.sourceRun?.title || null);

      const taskPreviews: UnifiedGoalTaskPreview[] = [];

      for (const t of rawGoalTasks) {
        const assigneeName =
          (t.assignee ? toMember(t.assignee).name : null) || t.assigneeName || null;
        const followerName =
          (t.follower ? toMember(t.follower).name : null) || t.followerName || null;
        const computedProgress = t.status === "done" ? 100 : t.progress ?? 0;
        const computedStatus = computeTaskStatus(t.status, computedProgress, t.dueDate);
        const importance = normalizeImportance(t.priority);
        const ownership = {
          assigneeMemberId: t.assigneeMemberId,
          assigneeName,
          assigneeEmail: t.assignee?.email ?? null,
          followerMemberId: t.followerMemberId,
          followerName,
          followerEmail: t.follower?.email ?? null,
        };
        const isAssignee = isTaskAssignee(enrichedActor, ownership);
        const isMine = isAssignee || isTaskFollower(enrichedActor, ownership);

        const preview: UnifiedGoalTaskPreview = {
          id: t.id,
          title: t.title,
          assigneeName,
          assigneeMemberId: t.assigneeMemberId,
          followerName,
          followerMemberId: t.followerMemberId,
          importance,
          status: computedStatus,
          progress: computedProgress,
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          weight: t.weight ?? null,
          cost: t.cost ?? null,
          currency: "SAR",
        };
        taskPreviews.push(preview);

        unifiedTasks.push({
          id: t.id,
          title: t.title,
          description: t.description ?? null,
          goalId: g.id,
          goalTitle: g.title,
          goalSourceType: srcInfo.sourceType,
          goalToolSlug: srcInfo.toolSlug,
          goalSource: srcInfo.source,
          goalReferenceType: g.referenceType || srcInfo.source,
          goalReferenceDetail: refDetail,
          planId: plan.id,
          planName: plan.name,
          planSourceType: "plan",
          isStandalone: false,
          departmentId: effectiveDeptId,
          departmentName: effectiveDeptName,
          assigneeMemberId: t.assigneeMemberId,
          assigneeName,
          followerMemberId: t.followerMemberId,
          followerName,
          importance,
          status: computedStatus,
          progress: computedProgress,
          dueDate: t.dueDate ? t.dueDate.toISOString() : null,
          weight: t.weight ?? null,
          cost: t.cost ?? null,
          currency: "SAR",
          createdAt: t.createdAt.toISOString(),
          canEdit: actor.isAdmin,
          canEditProgress: canUpdateTaskProgress(enrichedActor, ownership),
          canDelete: actor.isAdmin,
          isMine,
        });
      }

      const { progress, status, tasksDone } = computeGoalProgressAndStatus(g.status, taskPreviews);

      unifiedGoals.push({
        id: g.id,
        goalNumber: goalCounter++,
        title: g.title,
        description: g.description ?? null,
        sourceType: srcInfo.sourceType,
        toolSlug: srcInfo.toolSlug,
        source: srcInfo.source,
        referenceType: g.referenceType || srcInfo.source,
        referenceDetail: refDetail,
        sourceRun: g.sourceRun,
        planId: plan.id,
        planName: plan.name,
        planSourceType: "plan",
        departmentId: effectiveDeptId,
        departmentName: effectiveDeptName,
        tasksCount: taskPreviews.length,
        tasksDone,
        progress,
        status,
        startDate: g.startDate
          ? g.startDate.toISOString()
          : plan.startDate
            ? plan.startDate.toISOString()
            : null,
        dueDate: g.dueDate ? g.dueDate.toISOString() : plan.endDate ? plan.endDate.toISOString() : null,
        createdAt: g.createdAt.toISOString(),
        canEdit: actor.isAdmin,
        canDelete: actor.isAdmin,
        tasks: taskPreviews,
      });
    }

    if (actor.isAdmin || planHasVisibleTasks) {
      unifiedPlans.push({
        id: plan.id,
        name: plan.name,
        sourceType: "plan",
        toolSlug: null,
        departmentId: plan.department?.id ?? plan.departmentId ?? null,
        departmentName: plan.department?.name ?? null,
        canEditContent: actor.isAdmin,
        startDate: plan.startDate ? plan.startDate.toISOString() : null,
        endDate: plan.endDate ? plan.endDate.toISOString() : null,
      });
    }
  }

  // 2. Standalone ToolRun Plans
  for (const run of standaloneRuns) {
    const runGoals = customGoalsByRun.get(run.id) ?? [];
    let runHasVisibleTasks = false;

    for (const cg of runGoals) {
      const normalizedTitle = cg.goalText.trim();
      if (!normalizedTitle) continue;

      const visibleSwotTasks = cg.tasks.filter((st) =>
        canViewTask(enrichedActor, {
          assigneeName: st.assignee?.trim() || null,
          followerName: st.follower?.trim() || null,
        })
      );

      if (!actor.isAdmin && visibleSwotTasks.length === 0) continue;
      if (visibleSwotTasks.length > 0) runHasVisibleTasks = true;

      const srcInfo = resolveGoalSourceSlug({
        sourceType: cg.sourceType,
        toolSlug: cg.toolSlug || run.toolSlug,
        referenceType: cg.sourceType === "tool" ? (cg.toolSlug || run.toolSlug) : cg.sourceType,
      });

      const cgDeptId = cg.department?.id ?? cg.departmentId ?? run.department?.id ?? run.departmentId ?? null;
      const cgDeptName = cg.department?.name ?? run.department?.name ?? null;

      const refDetail =
        cg.referenceDetail ||
        (srcInfo.sourceType === "management"
          ? cgDeptName || "الإدارة"
          : srcInfo.sourceType === "kpi"
            ? normalizedTitle
            : srcInfo.sourceType === "custom"
              ? null
              : run.title);

      const taskPreviews: UnifiedGoalTaskPreview[] = [];

      for (const st of visibleSwotTasks) {
        const assigneeName = st.assignee?.trim() || null;
        const followerName = st.follower?.trim() || null;
        const computedProgress = st.status === "completed" ? 100 : st.progress ?? 0;
        const computedStatus = computeTaskStatus(st.status, computedProgress, st.dueDate);
        const importance = normalizeImportance(st.priority);
        const ownership = { assigneeName, followerName };
        const isAssignee = isTaskAssignee(enrichedActor, ownership);
        const isMine = isAssignee || isTaskFollower(enrichedActor, ownership);

        const preview: UnifiedGoalTaskPreview = {
          id: st.id,
          title: st.title,
          assigneeName,
          assigneeMemberId: null,
          followerName,
          followerMemberId: null,
          importance,
          status: computedStatus,
          progress: computedProgress,
          dueDate: st.dueDate ? st.dueDate.toISOString() : null,
          weight: st.weight ?? null,
          cost: st.cost ?? null,
          currency: st.currency || "SAR",
        };
        taskPreviews.push(preview);

        unifiedTasks.push({
          id: st.id,
          title: st.title,
          description: null,
          goalId: cg.id,
          goalTitle: normalizedTitle,
          goalSourceType: srcInfo.sourceType,
          goalToolSlug: srcInfo.toolSlug,
          goalSource: srcInfo.source,
          goalReferenceType: srcInfo.source,
          goalReferenceDetail: refDetail,
          planId: run.id,
          planName: run.title,
          planSourceType: "tool",
          isStandalone: false,
          departmentId: cgDeptId,
          departmentName: cgDeptName,
          assigneeMemberId: null,
          assigneeName,
          followerMemberId: null,
          followerName,
          importance,
          status: computedStatus,
          progress: computedProgress,
          dueDate: st.dueDate ? st.dueDate.toISOString() : null,
          weight: st.weight ?? null,
          cost: st.cost ?? null,
          currency: st.currency || "SAR",
          createdAt: st.createdAt.toISOString(),
          canEdit: actor.isAdmin,
          canEditProgress: canUpdateTaskProgress(enrichedActor, ownership),
          canDelete: actor.isAdmin,
          isMine,
        });
      }

      const { progress, status, tasksDone } = computeGoalProgressAndStatus("not_started", taskPreviews);

      unifiedGoals.push({
        id: cg.id,
        goalNumber: goalCounter++,
        title: normalizedTitle,
        description: null,
        sourceType: srcInfo.sourceType,
        toolSlug: srcInfo.toolSlug,
        source: srcInfo.source,
        referenceType: srcInfo.source,
        referenceDetail: refDetail,
        sourceRun: srcInfo.sourceType === "tool" ? { id: run.id, title: run.title, toolSlug: run.toolSlug } : null,
        planId: run.id,
        planName: run.title,
        planSourceType: "tool",
        departmentId: cgDeptId,
        departmentName: cgDeptName,
        tasksCount: taskPreviews.length,
        tasksDone,
        progress,
        status,
        startDate: run.createdAt.toISOString(),
        dueDate: null,
        createdAt: cg.createdAt.toISOString(),
        canEdit: actor.isAdmin,
        canDelete: actor.isAdmin,
        tasks: taskPreviews,
      });
    }

    if (actor.isAdmin || runHasVisibleTasks) {
      unifiedPlans.push({
        id: run.id,
        name: run.title,
        sourceType: "tool",
        toolSlug: run.toolSlug,
        departmentId: run.department?.id ?? run.departmentId ?? null,
        departmentName: run.department?.name ?? null,
        canEditContent: actor.isAdmin,
        startDate: run.createdAt.toISOString(),
        endDate: null,
      });
    }
  }

  // 3. المهام المستقلة — لا تدخل في أي هدف ولا في حساب تقدّمه أو أوزانه
  for (const t of allStandaloneTasks as typeof allPlanTasks) {
    if (t.planId || t.goalId || t.workspaceId !== actor.workspaceId) continue;
    const assigneeName = (t.assignee ? toMember(t.assignee).name : null) || t.assigneeName || null;
    const followerName = (t.follower ? toMember(t.follower).name : null) || t.followerName || null;
    const ownership = {
      assigneeMemberId: t.assigneeMemberId,
      assigneeName,
      assigneeEmail: t.assignee?.email ?? null,
      followerMemberId: t.followerMemberId,
      followerName,
      followerEmail: t.follower?.email ?? null,
    };
    if (!canViewTask(enrichedActor, ownership)) continue;

    const isAssignee = isTaskAssignee(enrichedActor, ownership);
    const isMine = isAssignee || isTaskFollower(enrichedActor, ownership);
    const computedProgress = t.status === "done" ? 100 : t.progress ?? 0;
    const computedStatus = computeTaskStatus(t.status, computedProgress, t.dueDate);
    unifiedTasks.push({
      id: t.id,
      title: t.title,
      description: t.description ?? null,
      goalId: null,
      goalTitle: null,
      goalSourceType: "standalone",
      goalToolSlug: null,
      goalSource: "standalone",
      goalReferenceType: null,
      goalReferenceDetail: null,
      planId: null,
      planName: null,
      planSourceType: null,
      isStandalone: true,
      departmentId: null,
      departmentName: null,
      assigneeMemberId: t.assigneeMemberId,
      assigneeName,
      followerMemberId: t.followerMemberId,
      followerName,
      importance: normalizeImportance(t.priority),
      status: computedStatus,
      progress: computedProgress,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      weight: null,
      cost: t.cost ?? null,
      currency: "SAR",
      createdAt: t.createdAt.toISOString(),
      canEdit: actor.isAdmin,
      canEditProgress: canUpdateTaskProgress(enrichedActor, ownership),
      canDelete: actor.isAdmin,
      isMine,
    });
  }

  return { plans: unifiedPlans, goals: unifiedGoals, tasks: unifiedTasks, actorUser };
}

// ——————————————————————————————————————————————
// Goals Endpoints Logic
// ——————————————————————————————————————————————

function filterGoalsList(goals: UnifiedGoalItem[], filters: GoalQueryFilters): UnifiedGoalItem[] {
  const q = filters.q?.trim().toLowerCase();
  const sourceFilter = (filters.source || filters.tool || "").trim().toLowerCase();
  const planId = filters.planId?.trim();
  const departmentId = filters.departmentId?.trim();
  const status = filters.status?.trim().toLowerCase();
  const startTs = filters.start ? new Date(`${filters.start}T00:00:00.000`).getTime() : null;
  const endTs = filters.end ? new Date(`${filters.end}T23:59:59.999`).getTime() : null;

  let list = goals.filter((g) => {
    if (planId && g.planId !== planId) return false;
    if (departmentId === "__none__") {
      if (g.departmentId) return false;
    } else if (departmentId && g.departmentId !== departmentId) {
      return false;
    }
    if (status && g.status !== status) return false;

    if (sourceFilter) {
      if (sourceFilter === "custom") {
        if (g.sourceType !== "custom" && g.source !== "custom") return false;
      } else if (sourceFilter.startsWith("custom:")) {
        const targetLabel = sourceFilter.slice("custom:".length).trim().replace(/\s+/g, " ");
        const goalLabel = (g.referenceDetail || "").trim().replace(/\s+/g, " ").toLowerCase();
        if ((g.sourceType !== "custom" && g.source !== "custom") || goalLabel !== targetLabel) return false;
      } else if (sourceFilter === "management") {
        if (g.sourceType !== "management" && g.source !== "management") return false;
      } else if (sourceFilter === "kpi") {
        if (g.sourceType !== "kpi" && g.source !== "kpi") return false;
      } else {
        if (g.source !== sourceFilter && g.toolSlug !== sourceFilter) return false;
      }
    }

    if (startTs !== null || endTs !== null) {
      const dateStr = g.dueDate || g.createdAt;
      const ts = new Date(dateStr).getTime();
      if (Number.isNaN(ts)) return false;
      if (startTs !== null && !Number.isNaN(startTs) && ts < startTs) return false;
      if (endTs !== null && !Number.isNaN(endTs) && ts > endTs) return false;
    }

    if (q) {
      const hay = [
        g.title,
        g.description,
        g.planName,
        g.departmentName,
        g.referenceDetail,
        sourceLabelAr(g.source),
        String(g.goalNumber),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const sortBy = filters.sortBy || "goalNumber";
  const dir = filters.sortOrder === "desc" ? -1 : 1;

  list = [...list].sort((a, b) => {
    if (sortBy === "createdAt") {
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
    }
    if (sortBy === "progress") {
      return (a.progress - b.progress) * dir;
    }
    if (sortBy === "tasksCount") {
      return (a.tasksCount - b.tasksCount) * dir;
    }
    if (sortBy === "title") {
      return a.title.localeCompare(b.title, "ar") * dir;
    }
    return (a.goalNumber - b.goalNumber) * dir;
  });

  return list;
}

export async function listWorkspaceGoals(
  actor: Actor,
  filters: GoalQueryFilters & { includeMeta?: boolean } = {}
) {
  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    const includeMeta = filters.includeMeta !== false;
    const [pageRes, metaRes] = await Promise.all([
      queryGoalsPageSql(actor, filters),
      includeMeta ? queryTaskFilterMetaSql(actor) : Promise.resolve(null),
    ]);

    return {
      goals: pageRes.goals,
      allCount: pageRes.allCount,
      total: pageRes.total,
      page: pageRes.page,
      limit: pageRes.limit,
      hasMore: pageRes.hasMore,
      hasDepartments: pageRes.hasDepartments || Boolean(metaRes?.meta.plans.some((p) => Boolean(p.departmentName))),
      plans: metaRes?.meta.plans ?? [],
      summary: pageRes.summary,
      _timing: { dbMs: pageRes.dbMs, metaMs: metaRes?.dbMs ?? 0 },
    };
  }

  const { plans, goals } = await loadWorkspaceGoalsAndTasks(actor);
  const filtered = filterGoalsList(goals, filters);

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 30));
  const total = filtered.length;
  const startIdx = (page - 1) * limit;
  const paginated = filtered.slice(startIdx, startIdx + limit);

  const hasDepartments =
    plans.some((p) => Boolean(p.departmentName)) || goals.some((g) => Boolean(g.departmentName));

  return {
    goals: paginated,
    allCount: goals.length,
    total,
    page,
    limit,
    hasMore: startIdx + paginated.length < total,
    hasDepartments,
    plans,
    summary: {
      totalGoals: goals.length,
      completedGoals: goals.filter((g) => g.status === "completed").length,
      inProgressGoals: goals.filter((g) => g.status === "in_progress").length,
      notStartedGoals: goals.filter((g) => g.status === "not_started").length,
      avgProgress:
        goals.length > 0
          ? Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length)
          : 0,
    },
  };
}

export async function createWorkspaceGoal(
  actor: Actor,
  input: {
    planId?: string;
    newPlanName?: string;
    departmentId?: string | null;
    title?: string;
    description?: string | null;
    source?: string | null;
    sourceType?: string | null;
    toolSlug?: string | null;
    referenceType?: string | null;
    referenceDetail?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
    weight?: number;
  }
) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("إنشاء الأهداف متاح للمالك والمدير فقط.");
  }

  const title = input.title?.trim();
  if (!title) {
    throw ApiError.invalidInput("نص الهدف مطلوب.");
  }

  const parsedStartDate = parseDate(input.startDate) ?? null;
  const parsedDueDate = parseDate(input.dueDate) ?? null;
  if (parsedStartDate && parsedDueDate && parsedDueDate.getTime() < parsedStartDate.getTime()) {
    throw ApiError.invalidInput("تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو مساوياً له.");
  }

  let targetPlanId = input.planId?.trim();

  // If the user opted to create a new plan inline inside the Add Goal modal
  if (!targetPlanId && input.newPlanName?.trim()) {
    const newPlanTitle = input.newPlanName.trim().slice(0, 120);
    let deptId = input.departmentId?.trim() || null;

    if (!deptId) {
      const existingDept = await prisma.department.findFirst({
        where: { workspaceId: actor.workspaceId },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      if (existingDept) {
        deptId = existingDept.id;
      } else {
        const createdDept = await prisma.department.create({
          data: {
            workspaceId: actor.workspaceId,
            name: "الإدارة العامة",
            createdById: actor.userId,
          },
          select: { id: true },
        });
        deptId = createdDept.id;
      }
    }

    const newPlan = await prisma.plan.create({
      data: {
        workspaceId: actor.workspaceId,
        departmentId: deptId,
        name: newPlanTitle,
        status: "active",
        startDate: parsedStartDate,
        endDate: parsedDueDate,
        createdById: actor.userId,
        members: {
          create: [{ workspaceMemberId: actor.memberId, role: "lead" }],
        },
      },
      select: { id: true },
    });
    targetPlanId = newPlan.id;
  }

  if (!targetPlanId) {
    throw ApiError.invalidInput("يجب ربط الهدف بخطة تشغيلية.");
  }

  const srcMeta = normalizeGoalSource({
    sourceType: input.sourceType,
    toolSlug: input.toolSlug,
    source: input.source,
    referenceType: input.referenceType,
  });

  // التحقق من الإدارة / القسم الموحّد (لا يغيّر قسم الخطة الأب، بل يُحفظ على الهدف مباشرة)
  let resolvedDeptId: string | null = input.departmentId?.trim() || null;
  let resolvedDeptName: string | null = null;
  if (resolvedDeptId) {
    const dept = await prisma.department.findFirst({
      where: { id: resolvedDeptId, workspaceId: actor.workspaceId },
      select: { id: true, name: true },
    });
    if (!dept) {
      throw ApiError.notFound("القسم المختار غير موجود.");
    }
    resolvedDeptId = dept.id;
    resolvedDeptName = dept.name;
  }

  let customLabel: string | null = null;
  if (srcMeta.sourceType === "custom") {
    const rawCustom =
      input.referenceDetail ||
      (input.source?.startsWith("custom:") ? input.source.slice("custom:".length) : null);
    if (!cleanCustomSourceLabel(rawCustom)) {
      throw ApiError.invalidInput("اسم المرجع المخصص مطلوب.");
    }
    customLabel = await resolveCanonicalCustomLabel(actor.workspaceId, rawCustom!);
  }

  // Check if targetPlanId is a formal Plan or a standalone ToolRun
  const formalPlan = await prisma.plan.findFirst({
    where: { id: targetPlanId, workspaceId: actor.workspaceId },
    select: { id: true, departmentId: true },
  });

  if (formalPlan) {
    const { plan, access } = await getPlanWithAccess(actor, formalPlan.id);
    if (!access.canEditContent) {
      throw ApiError.accessDenied("صلاحيتك في هذه الخطة لا تسمح بإضافة أهداف.");
    }

    // وراثة قسم الخطة تلقائياً إن لم يُحدَّد departmentId صريح للهدف
    if (!resolvedDeptId && input.departmentId === undefined && plan.departmentId) {
      const planDept = await prisma.department.findUnique({
        where: { id: plan.departmentId },
        select: { id: true, name: true },
      });
      if (planDept) {
        resolvedDeptId = planDept.id;
        resolvedDeptName = planDept.name;
      }
    }

    // عند مرجع «الإدارة»: نلزم اختيار القسم عند وجود أقسام
    if (srcMeta.sourceType === "management" && !resolvedDeptId) {
      const anyDept = await prisma.department.findFirst({
        where: { workspaceId: actor.workspaceId },
        select: { id: true },
      });
      if (anyDept) {
        throw ApiError.invalidInput("يرجى اختيار الإدارة / القسم.");
      }
    }

    const last = await prisma.planGoal.findFirst({
      where: { planId: plan.id },
      orderBy: { order: "desc" },
      select: { order: true },
    });

    let detail: string | null = null;
    if (srcMeta.sourceType === "custom") {
      detail = customLabel;
    } else if (srcMeta.sourceType === "management") {
      detail = resolvedDeptName || input.referenceDetail?.trim().slice(0, 300) || "الإدارة";
    } else {
      detail = input.referenceDetail?.trim().slice(0, 300) || null;
      if (!detail && srcMeta.sourceType === "kpi") {
        detail = title.slice(0, 200);
      }
    }

    const created = await prisma.planGoal.create({
      data: {
        planId: plan.id,
        departmentId: resolvedDeptId,
        title: title.slice(0, 200),
        description: input.description?.trim().slice(0, 1000) || null,
        weight: Math.min(100, Math.max(1, Number(input.weight) || 1)),
        sourceType: srcMeta.sourceType,
        toolSlug: srcMeta.toolSlug,
        referenceType: srcMeta.referenceType,
        referenceDetail: detail,
        startDate: parsedStartDate,
        dueDate: parsedDueDate,
        status: "not_started",
        order: (last?.order ?? -1) + 1,
        createdById: actor.userId,
      },
    });

    return { id: created.id, planId: plan.id };
  }

  // Otherwise check ToolRun
  const { run } = await getRunWithAccess(actor, targetPlanId, "edit");

  // وراثة قسم التحليل الأب تلقائياً لكل هدف ناتج عنه ما لم يُحدَّد قسم آخر صراحةً
  if (!resolvedDeptId && input.departmentId === undefined && run.departmentId) {
    const runDept = await prisma.department.findUnique({
      where: { id: run.departmentId },
      select: { id: true, name: true },
    });
    if (runDept) {
      resolvedDeptId = runDept.id;
      resolvedDeptName = runDept.name;
    }
  }

  if (srcMeta.sourceType === "management" && !resolvedDeptId) {
    const anyDept = await prisma.department.findFirst({
      where: { workspaceId: actor.workspaceId },
      select: { id: true },
    });
    if (anyDept) {
      throw ApiError.invalidInput("يرجى اختيار الإدارة / القسم.");
    }
  }

  const detail =
    srcMeta.sourceType === "custom"
      ? customLabel
      : srcMeta.sourceType === "management"
        ? resolvedDeptName || input.referenceDetail?.trim().slice(0, 300) || "الإدارة"
        : input.referenceDetail?.trim().slice(0, 300) ||
          (srcMeta.sourceType === "kpi" ? title.slice(0, 200) : run.title);

  const createdCustom = await prisma.swotCustomGoal.create({
    data: {
      swotAnalysisId: run.id,
      departmentId: resolvedDeptId,
      goalText: title.slice(0, 300),
      sourceType: srcMeta.sourceType,
      toolSlug: srcMeta.toolSlug,
      referenceDetail: detail,
    },
  });

  return { id: createdCustom.id, planId: run.id };
}

export async function updateWorkspaceGoal(
  actor: Actor,
  goalId: string,
  input: {
    title?: string;
    description?: string | null;
    planId?: string;
    departmentId?: string | null;
    source?: string | null;
    sourceType?: string | null;
    toolSlug?: string | null;
    referenceType?: string | null;
    referenceDetail?: string | null;
    startDate?: string | null;
    dueDate?: string | null;
    status?: string;
  }
) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("تعديل الأهداف متاح للمالك والمدير فقط.");
  }

  const planGoal = await prisma.planGoal.findUnique({
    where: { id: goalId },
    select: {
      id: true,
      planId: true,
      departmentId: true,
      sourceType: true,
      startDate: true,
      dueDate: true,
    },
  });

  const hasSourceChange =
    input.sourceType !== undefined ||
    input.toolSlug !== undefined ||
    input.source !== undefined ||
    input.referenceType !== undefined;

  const srcMeta = hasSourceChange
    ? normalizeGoalSource({
        sourceType: input.sourceType,
        toolSlug: input.toolSlug,
        source: input.source,
        referenceType: input.referenceType,
      })
    : null;

  if (planGoal) {
    const { plan, access } = await getPlanWithAccess(actor, planGoal.planId);
    if (!access.canEditContent) {
      throw ApiError.accessDenied("صلاحيتك لا تسمح بتعديل هذا الهدف.");
    }

    const parsedStartDate = parseDate(input.startDate);
    const parsedDueDate = parseDate(input.dueDate);
    const effectiveStart = parsedStartDate === undefined ? planGoal.startDate : parsedStartDate;
    const effectiveDue = parsedDueDate === undefined ? planGoal.dueDate : parsedDueDate;
    if (effectiveStart && effectiveDue && effectiveDue.getTime() < effectiveStart.getTime()) {
      throw ApiError.invalidInput("تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو مساوياً له.");
    }

    let nextPlanId = plan.id;
    if (input.planId && input.planId !== plan.id) {
      const targetPlan = await prisma.plan.findFirst({
        where: { id: input.planId, workspaceId: actor.workspaceId },
        select: { id: true },
      });
      if (targetPlan) {
        const { access: targetAccess } = await getPlanWithAccess(actor, targetPlan.id);
        if (!targetAccess.canEditContent) {
          throw ApiError.accessDenied("لا تملك صلاحية نقل الهدف إلى الخطة المختارة.");
        }
        nextPlanId = targetPlan.id;
        await prisma.planTask.updateMany({
          where: { goalId: planGoal.id },
          data: { planId: nextPlanId },
        });
      }
    }

    const effectiveSourceType = srcMeta?.sourceType ?? planGoal.sourceType;
    let nextDeptId: string | null | undefined = undefined;
    let resolvedDeptName: string | null = null;
    if (input.departmentId !== undefined) {
      if (input.departmentId && input.departmentId.trim()) {
        const dept = await prisma.department.findFirst({
          where: { id: input.departmentId.trim(), workspaceId: actor.workspaceId },
          select: { id: true, name: true },
        });
        if (!dept) throw ApiError.notFound("القسم المختار غير موجود.");
        nextDeptId = dept.id;
        resolvedDeptName = dept.name;
      } else {
        nextDeptId = null;
      }
    } else if (effectiveSourceType === "management" && planGoal.departmentId) {
      const dept = await prisma.department.findUnique({
        where: { id: planGoal.departmentId },
        select: { name: true },
      });
      resolvedDeptName = dept?.name ?? null;
    }

    const effectiveDeptId = nextDeptId === undefined ? planGoal.departmentId : nextDeptId;
    if (effectiveSourceType === "management" && !effectiveDeptId) {
      const anyDept = await prisma.department.findFirst({
        where: { workspaceId: actor.workspaceId },
        select: { id: true },
      });
      if (anyDept) {
        throw ApiError.invalidInput("يرجى اختيار الإدارة / القسم.");
      }
    }

    let nextReferenceDetail: string | null | undefined =
      input.referenceDetail !== undefined ? input.referenceDetail?.trim().slice(0, 300) || null : undefined;

    if (effectiveSourceType === "custom") {
      const rawCustom =
        input.referenceDetail ??
        (input.source?.startsWith("custom:") ? input.source.slice("custom:".length) : undefined);
      if (rawCustom !== undefined || srcMeta?.sourceType === "custom") {
        if (!cleanCustomSourceLabel(rawCustom)) {
          throw ApiError.invalidInput("اسم المرجع المخصص مطلوب.");
        }
        nextReferenceDetail = await resolveCanonicalCustomLabel(actor.workspaceId, rawCustom!);
      }
    } else if (effectiveSourceType === "management" && resolvedDeptName) {
      nextReferenceDetail = resolvedDeptName;
    }

    const updated = await prisma.planGoal.update({
      where: { id: planGoal.id },
      data: {
        planId: nextPlanId,
        ...(nextDeptId !== undefined ? { departmentId: nextDeptId } : {}),
        ...(input.title?.trim() ? { title: input.title.trim().slice(0, 200) } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim().slice(0, 1000) || null }
          : {}),
        ...(parsedStartDate !== undefined ? { startDate: parsedStartDate } : {}),
        ...(parsedDueDate !== undefined ? { dueDate: parsedDueDate } : {}),
        ...(input.status && ["not_started", "in_progress", "completed"].includes(input.status)
          ? { status: input.status }
          : {}),
        ...(srcMeta
          ? {
              sourceType: srcMeta.sourceType,
              toolSlug: srcMeta.toolSlug,
              referenceType: srcMeta.referenceType,
            }
          : {}),
        ...(nextReferenceDetail !== undefined ? { referenceDetail: nextReferenceDetail } : {}),
      },
    });
    return { id: updated.id };
  }

  const customGoal = await prisma.swotCustomGoal.findUnique({
    where: { id: goalId },
    select: { id: true, swotAnalysisId: true, sourceType: true, departmentId: true },
  });

  if (!customGoal) {
    throw ApiError.notFound("الهدف المطلوب غير موجود.");
  }

  await getRunWithAccess(actor, customGoal.swotAnalysisId, "edit");

  const effectiveSourceType = srcMeta?.sourceType ?? customGoal.sourceType;
  let nextDeptId: string | null | undefined = undefined;
  let resolvedDeptName: string | null = null;
  if (input.departmentId !== undefined) {
    if (input.departmentId && input.departmentId.trim()) {
      const dept = await prisma.department.findFirst({
        where: { id: input.departmentId.trim(), workspaceId: actor.workspaceId },
        select: { id: true, name: true },
      });
      if (!dept) throw ApiError.notFound("القسم المختار غير موجود.");
      nextDeptId = dept.id;
      resolvedDeptName = dept.name;
    } else {
      nextDeptId = null;
    }
  } else if (effectiveSourceType === "management" && customGoal.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: customGoal.departmentId },
      select: { name: true },
    });
    resolvedDeptName = dept?.name ?? null;
  }

  let nextReferenceDetail: string | null | undefined =
    input.referenceDetail !== undefined ? input.referenceDetail?.trim().slice(0, 300) || null : undefined;

  if (effectiveSourceType === "custom") {
    const rawCustom =
      input.referenceDetail ??
      (input.source?.startsWith("custom:") ? input.source.slice("custom:".length) : undefined);
    if (rawCustom !== undefined || srcMeta?.sourceType === "custom") {
      if (!cleanCustomSourceLabel(rawCustom)) {
        throw ApiError.invalidInput("اسم المرجع المخصص مطلوب.");
      }
      nextReferenceDetail = await resolveCanonicalCustomLabel(actor.workspaceId, rawCustom!);
    }
  } else if (effectiveSourceType === "management" && resolvedDeptName) {
    nextReferenceDetail = resolvedDeptName;
  }

  const updatedCustom = await prisma.swotCustomGoal.update({
    where: { id: customGoal.id },
    data: {
      ...(nextDeptId !== undefined ? { departmentId: nextDeptId } : {}),
      ...(input.title?.trim() ? { goalText: input.title.trim().slice(0, 300) } : {}),
      ...(srcMeta
        ? {
            sourceType: srcMeta.sourceType,
            toolSlug: srcMeta.toolSlug,
          }
        : {}),
      ...(nextReferenceDetail !== undefined ? { referenceDetail: nextReferenceDetail } : {}),
    },
  });

  return { id: updatedCustom.id };
}

export async function deleteWorkspaceGoal(actor: Actor, goalId: string) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("حذف الأهداف متاح للمالك والمدير فقط.");
  }

  const planGoal = await prisma.planGoal.findUnique({
    where: { id: goalId },
    select: { id: true, planId: true },
  });

  if (planGoal) {
    const { access } = await getPlanWithAccess(actor, planGoal.planId);
    if (!access.canEditContent) {
      throw ApiError.accessDenied("صلاحيتك لا تسمح بحذف هذا الهدف.");
    }
    await prisma.$transaction([
      prisma.planTask.deleteMany({ where: { goalId: planGoal.id } }),
      prisma.planGoal.delete({ where: { id: planGoal.id } }),
    ]);
    return { message: "تم حذف الهدف بنجاح." };
  }

  const customGoal = await prisma.swotCustomGoal.findUnique({
    where: { id: goalId },
    select: { id: true, swotAnalysisId: true },
  });

  if (!customGoal) {
    throw ApiError.notFound("الهدف المطلوب غير موجود.");
  }

  await getRunWithAccess(actor, customGoal.swotAnalysisId, "edit");
  await prisma.swotCustomGoal.delete({ where: { id: customGoal.id } });
  return { message: "تم حذف الهدف بنجاح." };
}

export async function buildGoalsExcel(actor: Actor, filters: GoalQueryFilters = {}): Promise<{ buffer: Buffer; filename: string }> {
  const { goals, hasDepartments } = await listWorkspaceGoals(actor, { ...filters, page: 1, limit: 5000 });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Enterplan";
  workbook.created = new Date();

  const ws = workbook.addWorksheet("إدارة الأهداف", {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 2 }],
  });

  const columns: Partial<ExcelJS.Column>[] = [
    { header: "رقم الهدف", key: "goalNumber", width: 12 },
    { header: "الهدف", key: "title", width: 42 },
    { header: "مرجع الهدف", key: "source", width: 22 },
    { header: "تفصيل المرجع", key: "referenceDetail", width: 26 },
    { header: "الخطة التابع لها", key: "planName", width: 28 },
    ...(hasDepartments ? [{ header: "القسم", key: "departmentName", width: 22 }] : []),
    { header: "عدد المهام", key: "tasksCount", width: 14 },
    { header: "نسبة الإنجاز", key: "progress", width: 16 },
    { header: "الحالة", key: "status", width: 16 },
    { header: "تاريخ الإنشاء", key: "createdAt", width: 18 },
  ];

  ws.columns = columns;

  // Title banner
  const lastColLetter = hasDepartments ? "J" : "I";
  ws.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = ws.getCell("A1");
  titleCell.value = "سجل إدارة الأهداف — جميع الخطط";
  titleCell.font = { name: "Cairo", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } };
  titleCell.alignment = { vertical: "middle", horizontal: "right" };
  ws.getRow(1).height = 30;

  // Header row
  const headerRow = ws.getRow(2);
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header as string;
    cell.font = { name: "Cairo", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  headerRow.height = 26;

  for (const g of goals) {
    const rowValues: Record<string, any> = {
      goalNumber: g.goalNumber,
      title: g.title,
      source: sourceLabelAr(g.source),
      referenceDetail: g.referenceDetail || "—",
      planName: g.planName,
      ...(hasDepartments ? { departmentName: g.departmentName || "—" } : {}),
      tasksCount: g.tasksCount,
      progress: `${g.progress}%`,
      status: goalStatusLabelAr(g.status),
      createdAt: g.createdAt.slice(0, 10),
    };
    const row = ws.addRow(rowValues);
    row.eachCell((cell) => {
      cell.font = { name: "Cairo", size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "right", wrapText: true };
    });
  }

  const raw = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer),
    filename: `goals-${new Date().toISOString().slice(0, 10)}.xlsx`,
  };
}

// ——————————————————————————————————————————————
// Tasks Endpoints Logic
// ——————————————————————————————————————————————

function filterTasksList(tasks: UnifiedTaskItem[], filters: TaskQueryFilters): UnifiedTaskItem[] {
  const q = filters.q?.trim().toLowerCase();
  const tab = filters.tab || "all";
  const assignee = filters.assignee?.trim();
  const status = filters.status?.trim().toLowerCase();
  const importance = filters.importance?.trim().toLowerCase();
  const planId = filters.planId?.trim();
  const goalId = filters.goalId?.trim();
  const linkType = filters.linkType;
  const departmentId = filters.departmentId?.trim();
  const sourceFilter = (filters.source || filters.tool || "").trim().toLowerCase();
  const startTs = filters.start ? new Date(`${filters.start}T00:00:00.000`).getTime() : null;
  const endTs = filters.end ? new Date(`${filters.end}T23:59:59.999`).getTime() : null;

  let list = tasks.filter((t) => {
    if (linkType === "standalone" && !t.isStandalone) return false;
    if (linkType === "goal" && t.isStandalone) return false;
    if (tab === "mine" && !t.isMine) return false;
    if (tab === "overdue" && t.status !== "overdue") return false;

    if (planId && t.planId !== planId) return false;
    if (goalId && t.goalId !== goalId) return false;
    if (departmentId && t.departmentId !== departmentId) return false;
    if (status && t.status !== status) return false;
    if (importance && t.importance !== importance) return false;

    if (assignee) {
      const matchId = t.assigneeMemberId === assignee;
      const matchName = t.assigneeName?.trim().toLowerCase() === assignee.toLowerCase();
      if (!matchId && !matchName) return false;
    }

    if (sourceFilter) {
      if (sourceFilter === "custom") {
        if (t.goalSourceType !== "custom" && t.goalSource !== "custom") return false;
      } else if (sourceFilter.startsWith("custom:")) {
        const targetLabel = sourceFilter.slice("custom:".length).trim().replace(/\s+/g, " ");
        const goalLabel = (t.goalReferenceDetail || "").trim().replace(/\s+/g, " ").toLowerCase();
        if ((t.goalSourceType !== "custom" && t.goalSource !== "custom") || goalLabel !== targetLabel) return false;
      } else if (sourceFilter === "management") {
        if (t.goalSourceType !== "management" && t.goalSource !== "management") return false;
      } else if (sourceFilter === "kpi") {
        if (t.goalSourceType !== "kpi" && t.goalSource !== "kpi") return false;
      } else {
        if (t.goalSource !== sourceFilter && t.goalToolSlug !== sourceFilter) return false;
      }
    }

    if (startTs !== null || endTs !== null) {
      if (!t.dueDate) return false;
      const ts = new Date(t.dueDate).getTime();
      if (Number.isNaN(ts)) return false;
      if (startTs !== null && !Number.isNaN(startTs) && ts < startTs) return false;
      if (endTs !== null && !Number.isNaN(endTs) && ts > endTs) return false;
    }

    if (q) {
      const hay = [
        t.title,
        t.goalTitle,
        t.planName,
        t.assigneeName,
        t.followerName,
        t.departmentName,
        t.isStandalone ? "مستقلة" : sourceLabelAr(t.goalSource),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const sortBy = filters.sortBy || "createdAt";
  const dir = filters.sortOrder === "asc" ? 1 : -1;

  list = [...list].sort((a, b) => {
    if (sortBy === "dueDate") {
      const aTs = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bTs = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return (aTs - bTs) * dir;
    }
    if (sortBy === "progress") {
      return (a.progress - b.progress) * dir;
    }
    if (sortBy === "cost") {
      return ((a.cost ?? 0) - (b.cost ?? 0)) * dir;
    }
    if (sortBy === "weight") {
      return ((a.weight ?? 0) - (b.weight ?? 0)) * dir;
    }
    return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
  });

  return list;
}

export async function getWorkspaceTaskCounts(actor: Actor) {
  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    return queryTaskCountsSql(actor);
  }
  const { tasks } = await loadWorkspaceGoalsAndTasks(actor);
  return {
    counts: {
      all: tasks.length,
      mine: tasks.filter((t) => t.isMine).length,
      overdue: tasks.filter((t) => t.status === "overdue").length,
      completed: tasks.filter((t) => t.status === "completed").length,
      inProgress: tasks.filter((t) => t.status === "in_progress").length,
      notStarted: tasks.filter((t) => t.status === "not_started").length,
    },
    dbMs: 0,
  };
}

export async function getWorkspaceTaskFilterMeta(actor: Actor) {
  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    return queryTaskFilterMetaSql(actor);
  }
  const { plans, goals } = await loadWorkspaceGoalsAndTasks(actor);
  return {
    meta: {
      plans,
      goals: goals.map((g) => ({
        id: g.id,
        goalNumber: g.goalNumber,
        title: g.title,
        planId: g.planId,
        planName: g.planName,
        planSourceType: g.planSourceType,
        source: g.source,
        sourceType: g.sourceType,
        referenceDetail: g.referenceDetail,
        canEdit: g.canEdit,
        tasksCount: g.tasksCount,
        currentWeightSum: g.tasks.reduce((sum, t) => sum + (t.weight ?? 0), 0),
      })),
    },
    dbMs: 0,
  };
}

export async function listWorkspaceTasks(
  actor: Actor,
  filters: TaskQueryFilters & { includeMeta?: boolean; includeCounts?: boolean } = {}
) {
  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    const includeMeta = Boolean(filters.includeMeta);
    const includeCounts = Boolean(filters.includeCounts);

    const [pageRes, countsRes, metaRes] = await Promise.all([
      queryTasksPageSql(actor, filters),
      includeCounts ? queryTaskCountsSql(actor) : Promise.resolve(null),
      includeMeta ? queryTaskFilterMetaSql(actor) : Promise.resolve(null),
    ]);

    return {
      tasks: pageRes.tasks,
      total: pageRes.total,
      page: pageRes.page,
      limit: pageRes.limit,
      hasMore: pageRes.hasMore,
      ...(metaRes ? { plans: metaRes.meta.plans, goals: metaRes.meta.goals } : {}),
      ...(countsRes ? { counts: countsRes.counts } : {}),
      _timing: {
        dbMs: pageRes.dbMs,
        countsMs: countsRes?.dbMs ?? 0,
        metaMs: metaRes?.dbMs ?? 0,
      },
    };
  }

  const { plans, goals, tasks } = await loadWorkspaceGoalsAndTasks(actor);
  const filtered = filterTasksList(tasks, filters);

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 30));
  const total = filtered.length;
  const startIdx = (page - 1) * limit;
  const paginated = filtered.slice(startIdx, startIdx + limit);

  return {
    tasks: paginated,
    total,
    page,
    limit,
    hasMore: startIdx + paginated.length < total,
    plans,
    goals: goals.map((g) => ({
      id: g.id,
      goalNumber: g.goalNumber,
      title: g.title,
      planId: g.planId,
      planName: g.planName,
      planSourceType: g.planSourceType,
      source: g.source,
      sourceType: g.sourceType,
      referenceDetail: g.referenceDetail,
      canEdit: g.canEdit,
      tasksCount: g.tasksCount,
      currentWeightSum: g.tasks.reduce((sum, t) => sum + (t.weight ?? 0), 0),
    })),
    counts: {
      all: tasks.length,
      mine: tasks.filter((t) => t.isMine).length,
      overdue: tasks.filter((t) => t.status === "overdue").length,
      completed: tasks.filter((t) => t.status === "completed").length,
      inProgress: tasks.filter((t) => t.status === "in_progress").length,
      notStarted: tasks.filter((t) => t.status === "not_started").length,
    },
  };
}

export interface TaskAssigneeInput {
  memberId?: string | null;
  name?: string | null;
  email?: string | null;
  invite?: boolean;
}

/**
 * جلب مهمة واحدة بالمعرّف — يرفض طلب العضو لأي مهمة لا تخصه (غير مسؤول عنها ولا معني بمتابعتها).
 */
export async function getWorkspaceTaskById(actor: Actor, taskId: string): Promise<UnifiedTaskItem> {
  const enrichedActor = await enrichActorIdentity(actor);

  const planTask = await prisma.planTask.findUnique({
    where: { id: taskId },
    include: {
      assignee: { select: memberSelect },
      follower: { select: memberSelect },
      goal: {
        include: {
          sourceRun: { select: { id: true, title: true, toolSlug: true } },
          department: { select: { id: true, name: true } },
        },
      },
      plan: {
        include: {
          department: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (planTask) {
    const taskWorkspaceId = planTask.plan?.workspaceId ?? planTask.workspaceId;
    if (taskWorkspaceId !== actor.workspaceId) {
      throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
    }

    const assigneeName =
      (planTask.assignee ? toMember(planTask.assignee).name : null) || planTask.assigneeName || null;
    const followerName =
      (planTask.follower ? toMember(planTask.follower).name : null) || planTask.followerName || null;
    const ownership = {
      assigneeMemberId: planTask.assigneeMemberId,
      assigneeName,
      assigneeEmail: planTask.assignee?.email ?? null,
      followerMemberId: planTask.followerMemberId,
      followerName,
      followerEmail: planTask.follower?.email ?? null,
    };

    if (!canViewTask(enrichedActor, ownership)) {
      throw ApiError.accessDenied("ليس لديك صلاحية الوصول إلى هذه المهمة.");
    }

    const isStandalone = !planTask.goalId;
    const srcInfo = !isStandalone && planTask.goal
      ? resolveGoalSourceSlug({
          sourceType: (planTask.goal as any).sourceType,
          toolSlug: (planTask.goal as any).toolSlug,
          referenceType: planTask.goal.referenceType,
          sourceRun: planTask.goal.sourceRun,
        })
      : null;

    const effectiveDeptId =
      planTask.goal?.department?.id ??
      planTask.goal?.departmentId ??
      planTask.plan?.department?.id ??
      planTask.plan?.departmentId ??
      null;
    const effectiveDeptName =
      planTask.goal?.department?.name ?? planTask.plan?.department?.name ?? null;
    const computedProgress = planTask.status === "done" ? 100 : planTask.progress ?? 0;
    const computedStatus = computeTaskStatus(planTask.status, computedProgress, planTask.dueDate);
    const isMine = isTaskAssignee(enrichedActor, ownership) || isTaskFollower(enrichedActor, ownership);

    return {
      id: planTask.id,
      title: planTask.title,
      description: planTask.description ?? null,
      goalId: planTask.goalId,
      goalTitle: planTask.goal?.title ?? null,
      goalSourceType: isStandalone ? "standalone" : srcInfo?.sourceType ?? "tool",
      goalToolSlug: isStandalone ? null : srcInfo?.toolSlug ?? null,
      goalSource: isStandalone ? "standalone" : srcInfo?.source ?? "swot",
      goalReferenceType: isStandalone ? null : planTask.goal?.referenceType || srcInfo?.source || null,
      goalReferenceDetail: isStandalone ? null : planTask.goal?.referenceDetail ?? effectiveDeptName ?? null,
      planId: planTask.plan?.id ?? null,
      planName: planTask.plan?.name ?? null,
      planSourceType: planTask.plan ? "plan" : null,
      isStandalone,
      departmentId: isStandalone ? null : effectiveDeptId,
      departmentName: isStandalone ? null : effectiveDeptName,
      assigneeMemberId: planTask.assigneeMemberId,
      assigneeName,
      followerMemberId: planTask.followerMemberId,
      followerName,
      importance: normalizeImportance(planTask.priority),
      status: computedStatus,
      progress: computedProgress,
      dueDate: planTask.dueDate ? planTask.dueDate.toISOString() : null,
      weight: isStandalone ? null : planTask.weight ?? null,
      cost: planTask.cost ?? null,
      currency: "SAR",
      createdAt: planTask.createdAt.toISOString(),
      canEdit: actor.isAdmin,
      canEditProgress: canUpdateTaskProgress(enrichedActor, ownership),
      canDelete: actor.isAdmin,
      isMine,
    };
  }

  const swotTask = await prisma.swotTask.findUnique({
    where: { id: taskId },
    include: {
      goal: {
        include: {
          department: { select: { id: true, name: true } },
          toolRun: {
            include: {
              department: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  });

  if (!swotTask || swotTask.goal.toolRun.workspaceId !== actor.workspaceId) {
    throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
  }

  const assigneeName = swotTask.assignee?.trim() || null;
  const followerName = swotTask.follower?.trim() || null;
  const ownership = { assigneeName, followerName };

  if (!canViewTask(enrichedActor, ownership)) {
    throw ApiError.accessDenied("ليس لديك صلاحية الوصول إلى هذه المهمة.");
  }

  const run = swotTask.goal.toolRun;
  const srcInfo = resolveGoalSourceSlug({
    sourceType: swotTask.goal.sourceType,
    toolSlug: swotTask.goal.toolSlug || run.toolSlug,
    referenceType: swotTask.goal.sourceType === "tool" ? (swotTask.goal.toolSlug || run.toolSlug) : swotTask.goal.sourceType,
  });
  const computedProgress = swotTask.status === "completed" ? 100 : swotTask.progress ?? 0;
  const computedStatus = computeTaskStatus(swotTask.status, computedProgress, swotTask.dueDate);
  const isMine = isTaskAssignee(enrichedActor, ownership) || isTaskFollower(enrichedActor, ownership);

  return {
    id: swotTask.id,
    title: swotTask.title,
    description: null,
    goalId: swotTask.goalId,
    goalTitle: swotTask.goal.goalText.trim(),
    goalSourceType: srcInfo.sourceType,
    goalToolSlug: srcInfo.toolSlug,
    goalSource: srcInfo.source,
    goalReferenceType: srcInfo.source,
    goalReferenceDetail: swotTask.goal.referenceDetail || run.title,
    planId: run.id,
    planName: run.title,
    planSourceType: "tool",
    isStandalone: false,
    departmentId: swotTask.goal.department?.id ?? run.department?.id ?? null,
    departmentName: swotTask.goal.department?.name ?? run.department?.name ?? null,
    assigneeMemberId: null,
    assigneeName,
    followerMemberId: null,
    followerName,
    importance: normalizeImportance(swotTask.priority),
    status: computedStatus,
    progress: computedProgress,
    dueDate: swotTask.dueDate ? swotTask.dueDate.toISOString() : null,
    weight: swotTask.weight ?? null,
    cost: swotTask.cost ?? null,
    currency: swotTask.currency || "SAR",
    createdAt: swotTask.createdAt.toISOString(),
    canEdit: actor.isAdmin,
    canEditProgress: canUpdateTaskProgress(enrichedActor, ownership),
    canDelete: actor.isAdmin,
    isMine,
  };
}

async function enrichActorIdentity(actor: Actor): Promise<Actor> {
  if (actor.userName !== undefined && actor.userEmail !== undefined && actor.memberEmail !== undefined) {
    return actor;
  }
  const [user, member] = await Promise.all([
    prisma.user.findUnique({ where: { id: actor.userId }, select: { name: true, email: true } }),
    prisma.workspaceMember.findUnique({ where: { id: actor.memberId }, select: { email: true } }),
  ]);
  return {
    ...actor,
    userName: user?.name ?? null,
    userEmail: user?.email ?? null,
    memberEmail: member?.email ?? null,
  };
}

function assertOnlyProgressUpdateFields(input: Record<string, unknown>) {
  const providedKeys = Object.entries(input)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key);
  const allowed = new Set(["status", "progress"]);
  if (providedKeys.length === 0 || !providedKeys.every((k) => allowed.has(k))) {
    throw ApiError.accessDenied(
      "يمكن للعضو تحديث حالة المهمة ونسبة إنجازها فقط، ولا يُسمح بتغيير المسؤول أو الأهمية أو التاريخ أو باقي الحقول."
    );
  }
}

export async function createWorkspaceTasks(
  actor: Actor,
  input: {
    /** نوع الارتباط: "goal" (افتراضي) أو "standalone" */
    linkType?: TaskLinkType | string;
    goalId?: string | null;
    title?: string;
    titles?: string[];
    description?: string | null;
    assigneeMemberId?: string | null;
    assigneeName?: string | null;
    assigneeEmail?: string | null;
    assignees?: TaskAssigneeInput[];
    followerMemberId?: string | null;
    followerName?: string | null;
    dueDate?: string | null;
    importance?: string;
    priority?: string;
    status?: string;
    progress?: number;
    weight?: number | null;
    cost?: number | null;
    currency?: string | null;
  }
) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("إنشاء وإسناد المهام متاح للمالك والمدير فقط.");
  }

  const linkType = parseTaskLinkType(input.linkType);
  const goalId = typeof input.goalId === "string" ? input.goalId.trim() : "";
  const isStandalone = linkType === "standalone";

  if (isStandalone) {
    // المهمة المستقلة: لا يُقبل أي goalId، ويلزم صلاحية الإسناد المعتادة (كتابة)
    if (goalId) {
      throw ApiError.invalidInput("لا يمكن تحديد هدف لمهمة مستقلة. اختر «مرتبطة بهدف» أو احذف الهدف.");
    }
    if (!actor.canWrite) {
      throw ApiError.accessDenied("صلاحيتك لا تسمح بإنشاء وإسناد المهام.");
    }
  } else if (!goalId) {
    throw ApiError.invalidInput("يجب ربط المهمة بهدف.");
  }

  // Collect task titles (supports single title or multiple titles)
  const rawTitles: string[] = [];
  if (Array.isArray(input.titles) && input.titles.length > 0) {
    for (const t of input.titles) {
      if (typeof t === "string" && t.trim()) rawTitles.push(t.trim().slice(0, 200));
    }
  } else if (input.title?.trim()) {
    rawTitles.push(input.title.trim().slice(0, 200));
  }

  if (rawTitles.length === 0) {
    throw ApiError.invalidInput("عنوان المهمة مطلوب.");
  }

  if (!input.dueDate || !parseDate(input.dueDate)) {
    throw ApiError.invalidInput("تاريخ الإنجاز مطلوب.");
  }
  const dueDate = parseDate(input.dueDate)!;

  // Collect assignees (supports single assignee or multiple assignees, plus email invite)
  const rawAssignees: TaskAssigneeInput[] = [];
  if (Array.isArray(input.assignees) && input.assignees.length > 0) {
    for (const a of input.assignees) {
      if (a && (a.memberId || a.name?.trim() || a.email?.trim())) {
        rawAssignees.push(a);
      }
    }
  } else if (input.assigneeMemberId || input.assigneeName?.trim() || input.assigneeEmail?.trim()) {
    rawAssignees.push({
      memberId: input.assigneeMemberId,
      name: input.assigneeName,
      email: input.assigneeEmail,
    });
  }

  if (rawAssignees.length === 0) {
    throw ApiError.invalidInput("المسؤول عن التنفيذ مطلوب.");
  }

  // Validate weight & cost
  let parsedWeight: number | null = null;
  if (input.weight !== undefined && input.weight !== null && String(input.weight).trim() !== "") {
    const n = Number(input.weight);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      throw ApiError.invalidInput("الوزن النسبي يجب أن يكون بين 0 و 100.");
    }
    parsedWeight = Math.round(n);
  }

  let parsedCost: number | null = null;
  if (input.cost !== undefined && input.cost !== null && String(input.cost).trim() !== "") {
    const c = Number(input.cost);
    if (!Number.isFinite(c) || c < 0) {
      throw ApiError.invalidInput("الموازنة يجب أن تكون رقماً غير سالب.");
    }
    parsedCost = c;
  }

  // Resolve workspace members & optionally invite new emails
  const workspace = await prisma.workspace.findUnique({
    where: { id: actor.workspaceId },
    select: { id: true, name: true },
  });
  const actorUser = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: { name: true, email: true },
  });

  const resolvedAssignees: Array<{
    memberId: string | null;
    name: string;
    email: string | null;
  }> = [];

  for (const a of rawAssignees) {
    if (a.memberId) {
      const m = await prisma.workspaceMember.findFirst({
        where: { id: a.memberId, workspaceId: actor.workspaceId },
        include: { user: { select: { name: true, email: true } } },
      });
      if (m) {
        resolvedAssignees.push({
          memberId: m.id,
          name: m.user?.name || a.name?.trim() || m.email,
          email: m.user?.email || m.email,
        });
        continue;
      }
    }

    const cleanEmail = a.email?.trim().toLowerCase() || null;
    const cleanName = a.name?.trim() || cleanEmail || "مسؤول";

    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      const existingMember = await prisma.workspaceMember.findUnique({
        where: { workspaceId_email: { workspaceId: actor.workspaceId, email: cleanEmail } },
        include: { user: { select: { name: true, email: true } } },
      });

      if (existingMember) {
        resolvedAssignees.push({
          memberId: existingMember.id,
          name: existingMember.user?.name || cleanName,
          email: cleanEmail,
        });
        continue;
      }

      // Create workspace invite if not already invited
      const existingInvite = await prisma.workspaceInvite.findFirst({
        where: { workspaceId: actor.workspaceId, email: cleanEmail, accepted: false },
      });
      if (!existingInvite && workspace) {
        const token = crypto.randomBytes(32).toString("hex");
        await prisma.workspaceInvite.create({
          data: {
            workspaceId: actor.workspaceId,
            name: cleanName,
            email: cleanEmail,
            token,
            role: "member",
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          },
        });
        sendWorkspaceInviteEmail({
          email: cleanEmail,
          token,
          workspaceName: workspace.name,
          inviterName: actorUser?.name || "فريق العمل",
          role: "member",
        }).catch(() => {});
      }
    }

    resolvedAssignees.push({
      memberId: null,
      name: cleanName,
      email: cleanEmail,
    });
  }

  // Resolve follower
  let resolvedFollowerMemberId: string | null = input.followerMemberId || null;
  let resolvedFollowerName: string | null = input.followerName?.trim() || null;
  if (resolvedFollowerMemberId) {
    const fm = await prisma.workspaceMember.findFirst({
      where: { id: resolvedFollowerMemberId, workspaceId: actor.workspaceId },
      include: { user: { select: { name: true, email: true } } },
    });
    if (fm) {
      resolvedFollowerName = fm.user?.name || fm.email;
    } else {
      resolvedFollowerMemberId = null;
    }
  }

  const importance = normalizeImportance(input.importance || input.priority);
  const rawStatus = (input.status || "not_started").toLowerCase();
  const isCompleted = rawStatus === "completed" || rawStatus === "done" || Number(input.progress) === 100;
  const isInProgress = !isCompleted && (rawStatus === "in_progress" || Number(input.progress) > 0);
  const initialProgress = isCompleted ? 100 : Math.min(100, Math.max(0, Math.round(Number(input.progress) || 0)));

  // المهمة المستقلة: تُحفظ بلا خطة وبلا هدف وبلا وزن (الوزن حصّة داخل الهدف)
  if (isStandalone) {
    const lastStandalone = await prisma.planTask.findFirst({
      where: { workspaceId: actor.workspaceId, planId: null },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    let nextStandaloneOrder = (lastStandalone?.order ?? -1) + 1;
    const standaloneStatus = isCompleted ? "done" : isInProgress ? "in_progress" : "todo";
    const standalonePriority = toBackendPriority(importance);
    const standaloneIds: string[] = [];

    for (const title of rawTitles) {
      for (const assignee of resolvedAssignees) {
        const created = await prisma.planTask.create({
          data: {
            planId: null,
            workspaceId: actor.workspaceId,
            goalId: null,
            title,
            description: input.description?.trim().slice(0, 2000) || null,
            assigneeMemberId: assignee.memberId,
            assigneeName: assignee.name,
            followerMemberId: resolvedFollowerMemberId,
            followerName: resolvedFollowerName,
            dueDate,
            priority: standalonePriority,
            status: standaloneStatus,
            progress: initialProgress,
            weight: null,
            cost: parsedCost,
            order: nextStandaloneOrder++,
            createdById: actor.userId,
          },
          select: { id: true },
        });
        standaloneIds.push(created.id);

        if (assignee.email) {
          sendTaskAssignedEmail({
            email: assignee.email,
            assigneeName: assignee.name,
            taskTitle: title,
            goalTitle: null,
            planName: null,
            dueDate: dueDate.toISOString(),
            assignerName: actorUser?.name,
          }).catch(() => {});
        }
      }
    }

    return { createdCount: standaloneIds.length, ids: standaloneIds };
  }

  // Check if goalId belongs to PlanGoal or SwotCustomGoal
  const planGoal = await prisma.planGoal.findUnique({
    where: { id: goalId },
    include: { plan: { select: { id: true, name: true } } },
  });

  const createdIds: string[] = [];
  let targetGoalTitle = "";
  let targetPlanName = "";

  if (planGoal) {
    const { access } = await getPlanWithAccess(actor, planGoal.planId);
    if (!access.canEditContent) {
      throw ApiError.accessDenied("صلاحيتك في هذه الخطة لا تسمح بإضافة مهام.");
    }
    targetGoalTitle = planGoal.title;
    targetPlanName = planGoal.plan.name;

    const lastTask = await prisma.planTask.findFirst({
      where: { planId: planGoal.planId },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    let nextOrder = (lastTask?.order ?? -1) + 1;

    const planTaskStatus = isCompleted ? "done" : isInProgress ? "in_progress" : "todo";
    const planTaskPriority = toBackendPriority(importance);

    for (const title of rawTitles) {
      for (const assignee of resolvedAssignees) {
        const created = await prisma.planTask.create({
          data: {
            planId: planGoal.planId,
            workspaceId: actor.workspaceId,
            goalId: planGoal.id,
            title,
            description: input.description?.trim().slice(0, 2000) || null,
            assigneeMemberId: assignee.memberId,
            assigneeName: assignee.name,
            followerMemberId: resolvedFollowerMemberId,
            followerName: resolvedFollowerName,
            dueDate,
            priority: planTaskPriority,
            status: planTaskStatus,
            progress: initialProgress,
            weight: parsedWeight,
            cost: parsedCost,
            order: nextOrder++,
            createdById: actor.userId,
          },
          select: { id: true },
        });
        createdIds.push(created.id);

        if (assignee.email) {
          sendTaskAssignedEmail({
            email: assignee.email,
            assigneeName: assignee.name,
            taskTitle: title,
            goalTitle: targetGoalTitle,
            planName: targetPlanName,
            dueDate: dueDate.toISOString(),
            assignerName: actorUser?.name,
          }).catch(() => {});
        }
      }
    }

    return { createdCount: createdIds.length, ids: createdIds };
  }

  // Otherwise SwotCustomGoal
  const customGoal = await prisma.swotCustomGoal.findUnique({
    where: { id: goalId },
    include: { toolRun: { select: { id: true, title: true } } },
  });

  if (!customGoal) {
    throw ApiError.notFound("الهدف المختار غير موجود.");
  }

  await getRunWithAccess(actor, customGoal.swotAnalysisId, "edit");
  targetGoalTitle = customGoal.goalText;
  targetPlanName = customGoal.toolRun.title;

  const swotStatus = isCompleted ? "completed" : isInProgress ? "in_progress" : "not_started";
  const pendingEmails: Array<{ email: string; assigneeName: string; taskTitle: string }> = [];

  await prisma.$transaction(
    async (tx) => {
      let nextTaskIndex = await lockGoalAndGetNextTaskIndex(tx, customGoal.id);
      if (nextTaskIndex === null) {
        throw ApiError.notFound("الهدف المختار غير موجود.");
      }

      for (const title of rawTitles) {
        for (const assignee of resolvedAssignees) {
          const created = await tx.swotTask.create({
            data: {
              goalId: customGoal.id,
              goalIndex: 1,
              taskIndex: nextTaskIndex++,
              title,
              dueDate,
              assignee: assignee.name,
              follower: resolvedFollowerName,
              weight: parsedWeight,
              cost: parsedCost,
              currency: parsedCost !== null ? (input.currency || "SAR") : null,
              priority: importance,
              status: swotStatus,
              progress: initialProgress,
              createdBy: actor.userId,
            },
            select: { id: true },
          });
          createdIds.push(created.id);

          if (assignee.email) {
            pendingEmails.push({
              email: assignee.email,
              assigneeName: assignee.name,
              taskTitle: title,
            });
          }
        }
      }
    },
    SWOT_TASK_TX_OPTIONS
  );

  for (const item of pendingEmails) {
    sendTaskAssignedEmail({
      email: item.email,
      assigneeName: item.assigneeName,
      taskTitle: item.taskTitle,
      goalTitle: targetGoalTitle,
      planName: targetPlanName,
      dueDate: dueDate.toISOString(),
      assignerName: actorUser?.name,
    }).catch(() => {});
  }

  return { createdCount: createdIds.length, ids: createdIds };
}

export async function updateWorkspaceTask(
  actor: Actor,
  taskId: string,
  input: {
    /** "goal" أو "standalone" — عند الحذف/الإرسال يتم تحويل المهمة بين النوعين */
    linkType?: TaskLinkType | string;
    goalId?: string | null;
    title?: string;
    description?: string | null;
    assigneeMemberId?: string | null;
    assigneeName?: string | null;
    followerMemberId?: string | null;
    followerName?: string | null;
    dueDate?: string | null;
    importance?: string;
    priority?: string;
    status?: string;
    progress?: number;
    weight?: number | null;
    cost?: number | null;
  }
) {
  const requestedLinkType: TaskLinkType | undefined =
    input.linkType === undefined || input.linkType === null || input.linkType === ""
      ? undefined
      : parseTaskLinkType(input.linkType);
  const requestedGoalId = typeof input.goalId === "string" ? input.goalId.trim() : "";
  if (requestedLinkType === "standalone" && requestedGoalId) {
    throw ApiError.invalidInput("لا يمكن تحديد هدف لمهمة مستقلة. اختر «مرتبطة بهدف» أو احذف الهدف.");
  }
  if (requestedLinkType === "goal" && !requestedGoalId && input.goalId !== undefined) {
    throw ApiError.invalidInput("يجب ربط المهمة بهدف.");
  }

  const enrichedActor = await enrichActorIdentity(actor);

  // Check PlanTask first
  const planTask = await prisma.planTask.findUnique({
    where: { id: taskId },
    include: {
      assignee: { select: memberSelect },
      follower: { select: memberSelect },
      goal: { select: { id: true, title: true } },
      plan: { select: { id: true, name: true, workspaceId: true } },
    },
  });

  if (planTask) {
    const taskWorkspaceId = planTask.plan?.workspaceId ?? planTask.workspaceId;
    if (taskWorkspaceId !== actor.workspaceId) {
      throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
    }

    const wasStandalone = !planTask.planId;
    if (!actor.isAdmin) {
      const ownership = {
        assigneeMemberId: planTask.assigneeMemberId,
        assigneeName: (planTask.assignee ? toMember(planTask.assignee).name : null) || planTask.assigneeName || null,
        assigneeEmail: planTask.assignee?.email ?? null,
        followerMemberId: planTask.followerMemberId,
        followerName: (planTask.follower ? toMember(planTask.follower).name : null) || planTask.followerName || null,
        followerEmail: planTask.follower?.email ?? null,
      };
      const isAssignee = isTaskAssignee(enrichedActor, ownership);
      const isFollower = isTaskFollower(enrichedActor, ownership);
      if (!isAssignee && !isFollower) {
        throw ApiError.accessDenied("ليس لديك صلاحية الوصول إلى هذه المهمة.");
      }
      if (!isAssignee) {
        throw ApiError.accessDenied("المعني بالمتابعة يملك صلاحية المشاهدة فقط.");
      }
      if (!actor.canWrite) {
        throw ApiError.accessDenied("صلاحيتك لا تسمح بتعديل هذه المهمة.");
      }
      assertOnlyProgressUpdateFields(input as Record<string, unknown>);
    }

    // تحديد الارتباط الجديد (تحويل بين «مستقلة» و«مرتبطة بهدف»)
    let linkPatch: { planId?: string | null; workspaceId?: string | null; goalId?: string | null } = {};
    let forceNullWeight = false;
    const targetIsStandalone =
      requestedLinkType === "standalone"
        ? true
        : requestedLinkType === "goal" || requestedGoalId
          ? false
          : wasStandalone;

    if (targetIsStandalone && !wasStandalone) {
      // مرتبطة ← مستقلة
      linkPatch = { planId: null, workspaceId: actor.workspaceId, goalId: null };
      forceNullWeight = true;
    } else if (!targetIsStandalone && (wasStandalone || (requestedGoalId && requestedGoalId !== planTask.goalId))) {
      // مستقلة ← مرتبطة، أو نقل إلى هدف آخر: يجب أن يكون الهدف موجوداً وللمستخدم صلاحية عليه
      if (!requestedGoalId) {
        throw ApiError.invalidInput("يجب ربط المهمة بهدف.");
      }
      const targetGoal = await prisma.planGoal.findUnique({
        where: { id: requestedGoalId },
        select: { id: true, planId: true },
      });
      if (!targetGoal) {
        throw ApiError.notFound("الهدف المختار غير موجود أو لا يدعم تحويل المهمة إليه.");
      }
      const { access: targetAccess } = await getPlanWithAccess(actor, targetGoal.planId);
      if (!targetAccess.canEditContent) {
        throw ApiError.accessDenied("صلاحيتك في هذه الخطة لا تسمح بإضافة مهام.");
      }
      linkPatch = { planId: targetGoal.planId, workspaceId: actor.workspaceId, goalId: targetGoal.id };
    }

    let nextAssigneeMemberId = input.assigneeMemberId;
    let nextAssigneeName = input.assigneeName;
    if (input.assigneeMemberId !== undefined) {
      if (input.assigneeMemberId) {
        const m = await prisma.workspaceMember.findFirst({
          where: { id: input.assigneeMemberId, workspaceId: actor.workspaceId },
          include: { user: { select: { name: true, email: true } } },
        });
        if (m) {
          nextAssigneeMemberId = m.id;
          nextAssigneeName = m.user?.name || m.email;
        } else {
          nextAssigneeMemberId = null;
          nextAssigneeName = input.assigneeName ?? input.assigneeMemberId;
        }
      } else {
        nextAssigneeMemberId = null;
      }
    }

    let nextFollowerMemberId = input.followerMemberId;
    let nextFollowerName = input.followerName;
    if (input.followerMemberId !== undefined) {
      if (input.followerMemberId) {
        const fm = await prisma.workspaceMember.findFirst({
          where: { id: input.followerMemberId, workspaceId: actor.workspaceId },
          include: { user: { select: { name: true, email: true } } },
        });
        if (fm) {
          nextFollowerMemberId = fm.id;
          nextFollowerName = fm.user?.name || fm.email;
        } else {
          nextFollowerMemberId = null;
          nextFollowerName = input.followerName ?? input.followerMemberId;
        }
      } else {
        nextFollowerMemberId = null;
      }
    }

    let nextStatus: string | undefined;
    let nextProgress: number | undefined;
    if (input.status !== undefined) {
      const st = input.status.toLowerCase();
      if (st === "completed" || st === "done") {
        nextStatus = "done";
        nextProgress = 100;
      } else if (st === "in_progress") {
        nextStatus = "in_progress";
      } else {
        nextStatus = "todo";
        if (input.progress === undefined && planTask.progress === 100) {
          nextProgress = 0;
        }
      }
    }
    if (input.progress !== undefined) {
      const p = Math.min(100, Math.max(0, Math.round(Number(input.progress) || 0)));
      nextProgress = p;
      if (p === 100) nextStatus = "done";
      else if (p > 0 && !nextStatus && planTask.status === "todo") nextStatus = "in_progress";
      else if (p < 100 && !nextStatus && planTask.status === "done") nextStatus = "in_progress";
    }

    const nextPriority =
      input.importance !== undefined || input.priority !== undefined
        ? toBackendPriority(input.importance || input.priority)
        : undefined;

    const dueDate = parseDate(input.dueDate);

    let nextWeight: number | null | undefined;
    if (input.weight !== undefined) {
      if (input.weight === null || String(input.weight).trim() === "") nextWeight = null;
      else nextWeight = Math.min(100, Math.max(0, Math.round(Number(input.weight) || 0)));
    }

    let nextCost: number | null | undefined;
    if (input.cost !== undefined) {
      if (input.cost === null || String(input.cost).trim() === "") nextCost = null;
      else nextCost = Math.max(0, Number(input.cost) || 0);
    }

    const updated = await prisma.planTask.update({
      where: { id: planTask.id },
      data: {
        ...linkPatch,
        ...(input.title?.trim() ? { title: input.title.trim().slice(0, 200) } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim().slice(0, 2000) || null }
          : {}),
        ...(nextAssigneeMemberId !== undefined ? { assigneeMemberId: nextAssigneeMemberId } : {}),
        ...(nextAssigneeName !== undefined ? { assigneeName: nextAssigneeName?.trim() || null } : {}),
        ...(nextFollowerMemberId !== undefined ? { followerMemberId: nextFollowerMemberId } : {}),
        ...(nextFollowerName !== undefined ? { followerName: nextFollowerName?.trim() || null } : {}),
        ...(dueDate !== undefined ? { dueDate } : {}),
        ...(nextPriority !== undefined ? { priority: nextPriority } : {}),
        ...(nextStatus !== undefined ? { status: nextStatus } : {}),
        ...(nextProgress !== undefined ? { progress: nextProgress } : {}),
        // الوزن حصّة داخل هدف: لا معنى له للمهمة المستقلة
        ...(forceNullWeight || (targetIsStandalone && nextWeight !== undefined)
          ? { weight: null }
          : nextWeight !== undefined
            ? { weight: nextWeight }
            : {}),
        ...(nextCost !== undefined ? { cost: nextCost } : {}),
      },
      select: { id: true },
    });

    return { id: updated.id };
  }

  // Otherwise check SwotTask
  const swotTask = await prisma.swotTask.findUnique({
    where: { id: taskId },
    include: {
      goal: {
        select: {
          swotAnalysisId: true,
          toolRun: { select: { workspaceId: true } },
        },
      },
    },
  });

  if (!swotTask || swotTask.goal.toolRun.workspaceId !== actor.workspaceId) {
    throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
  }

  if (!actor.isAdmin) {
    const ownership = {
      assigneeName: swotTask.assignee?.trim() || null,
      followerName: swotTask.follower?.trim() || null,
    };
    const isAssignee = isTaskAssignee(enrichedActor, ownership);
    const isFollower = isTaskFollower(enrichedActor, ownership);
    if (!isAssignee && !isFollower) {
      throw ApiError.accessDenied("ليس لديك صلاحية الوصول إلى هذه المهمة.");
    }
    if (!isAssignee) {
      throw ApiError.accessDenied("المعني بالمتابعة يملك صلاحية المشاهدة فقط.");
    }
    if (!actor.canWrite) {
      throw ApiError.accessDenied("صلاحيتك لا تسمح بتعديل هذه المهمة.");
    }
    assertOnlyProgressUpdateFields(input as Record<string, unknown>);
  }

  if (requestedLinkType === "standalone") {
    throw ApiError.badRequest("لا يمكن تحويل مهمة مرتبطة بأداة تحليل إلى مهمة مستقلة. أنشئ مهمة مستقلة جديدة بدلاً من ذلك.");
  }

  let nextAssignee = input.assigneeName;
  if (input.assigneeMemberId && !nextAssignee) {
    const m = await prisma.workspaceMember.findFirst({
      where: { id: input.assigneeMemberId, workspaceId: actor.workspaceId },
      include: { user: { select: { name: true, email: true } } },
    });
    nextAssignee = m ? m.user?.name || m.email : input.assigneeMemberId;
  }

  let nextFollower = input.followerName;
  if (input.followerMemberId && !nextFollower) {
    const fm = await prisma.workspaceMember.findFirst({
      where: { id: input.followerMemberId, workspaceId: actor.workspaceId },
      include: { user: { select: { name: true, email: true } } },
    });
    nextFollower = fm ? fm.user?.name || fm.email : input.followerMemberId;
  }

  let finalStatus = input.status ?? swotTask.status;
  if (finalStatus === "done") finalStatus = "completed";
  if (finalStatus === "todo") finalStatus = "not_started";
  let finalProgress =
    input.progress !== undefined
      ? Math.min(100, Math.max(0, Math.round(Number(input.progress) || 0)))
      : swotTask.progress;

  if (finalStatus === "completed") finalProgress = 100;
  else if (finalProgress === 100 && input.status === undefined) finalStatus = "completed";
  else if (finalProgress < 100 && swotTask.status === "completed" && input.status === undefined) {
    finalStatus = finalProgress > 0 ? "in_progress" : "not_started";
  }

  const nextPriority =
    input.importance !== undefined || input.priority !== undefined
      ? normalizeImportance(input.importance || input.priority)
      : undefined;

  let nextWeight: number | null | undefined;
  if (input.weight !== undefined) {
    if (input.weight === null || String(input.weight).trim() === "") nextWeight = null;
    else nextWeight = Math.min(100, Math.max(0, Math.round(Number(input.weight) || 0)));
  }

  let nextCost: number | null | undefined;
  if (input.cost !== undefined) {
    if (input.cost === null || String(input.cost).trim() === "") nextCost = null;
    else nextCost = Math.max(0, Number(input.cost) || 0);
  }

  const updatedSwot = await prisma.swotTask.update({
    where: { id: swotTask.id },
    data: {
      ...(input.goalId ? { goalId: input.goalId } : {}),
      ...(input.title?.trim() ? { title: input.title.trim().slice(0, 200) } : {}),
      ...(nextAssignee !== undefined ? { assignee: nextAssignee || "غير محدد" } : {}),
      ...(nextFollower !== undefined ? { follower: nextFollower || null } : {}),
      ...(input.dueDate ? { dueDate: new Date(input.dueDate) } : {}),
      ...(nextPriority !== undefined ? { priority: nextPriority } : {}),
      ...(nextWeight !== undefined ? { weight: nextWeight } : {}),
      ...(nextCost !== undefined ? { cost: nextCost } : {}),
      status: finalStatus,
      progress: finalProgress,
    },
    select: { id: true },
  });

  return { id: updatedSwot.id };
}

export async function deleteWorkspaceTask(actor: Actor, taskId: string) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("حذف المهام متاح للمالك والمدير فقط.");
  }

  const planTask = await prisma.planTask.findUnique({
    where: { id: taskId },
    select: { id: true, planId: true, workspaceId: true, createdById: true },
  });

  if (planTask) {
    if (planTask.planId) {
      const { access } = await getPlanWithAccess(actor, planTask.planId);
      if (!access.canEditContent) {
        throw ApiError.accessDenied("صلاحيتك لا تسمح بحذف هذه المهمة.");
      }
    } else {
      // مهمة مستقلة: يحذفها المدير أو منشئها فقط
      if (planTask.workspaceId !== actor.workspaceId) {
        throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
      }
      if (!actor.isAdmin && !(actor.canWrite && planTask.createdById === actor.userId)) {
        throw ApiError.accessDenied("صلاحيتك لا تسمح بحذف هذه المهمة.");
      }
    }
    await prisma.planTask.delete({ where: { id: planTask.id } });
    return { message: "تم حذف المهمة بنجاح." };
  }

  const swotTask = await prisma.swotTask.findUnique({
    where: { id: taskId },
    include: { goal: { select: { swotAnalysisId: true } } },
  });

  if (!swotTask) {
    throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
  }

  await getRunWithAccess(actor, swotTask.goal.swotAnalysisId, "edit");
  await prisma.swotTask.delete({ where: { id: swotTask.id } });
  return { message: "تم حذف المهمة بنجاح." };
}

export async function buildTasksExcel(actor: Actor, filters: TaskQueryFilters = {}): Promise<{ buffer: Buffer; filename: string }> {
  const { tasks } = await listWorkspaceTasks(actor, { ...filters, page: 1, limit: 5000 });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Enterplan";
  workbook.created = new Date();

  const ws = workbook.addWorksheet("إدارة المهام", {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 2 }],
  });

  const columns: Partial<ExcelJS.Column>[] = [
    { header: "المهمة", key: "title", width: 36 },
    { header: "الهدف التابعة له", key: "goalTitle", width: 34 },
    { header: "مرجع الهدف", key: "goalSource", width: 20 },
    { header: "الخطة", key: "planName", width: 26 },
    { header: "القسم", key: "departmentName", width: 20 },
    { header: "المسؤول", key: "assigneeName", width: 20 },
    { header: "المعني بالمتابعة", key: "followerName", width: 20 },
    { header: "الأهمية", key: "importance", width: 14 },
    { header: "الحالة", key: "status", width: 16 },
    { header: "نسبة الإنجاز", key: "progress", width: 14 },
    { header: "تاريخ الإنجاز", key: "dueDate", width: 16 },
    { header: "الوزن النسبي", key: "weight", width: 14 },
    { header: "الموازنة", key: "cost", width: 16 },
  ];

  ws.columns = columns;

  ws.mergeCells("A1:M1");
  const titleCell = ws.getCell("A1");
  titleCell.value = "سجل إدارة المهام — جميع الخطط";
  titleCell.font = { name: "Cairo", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } };
  titleCell.alignment = { vertical: "middle", horizontal: "right" };
  ws.getRow(1).height = 30;

  const headerRow = ws.getRow(2);
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header as string;
    cell.font = { name: "Cairo", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF065F46" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  headerRow.height = 26;

  for (const t of tasks) {
    const row = ws.addRow({
      title: t.title,
      goalTitle: t.isStandalone ? "مهمة مستقلة" : t.goalTitle,
      goalSource: t.isStandalone ? "—" : sourceLabelAr(t.goalSource),
      planName: t.planName || "—",
      departmentName: t.departmentName || "—",
      assigneeName: t.assigneeName || "—",
      followerName: t.followerName || "—",
      importance: importanceLabelAr(t.importance),
      status: taskStatusLabelAr(t.status),
      progress: `${t.progress}%`,
      dueDate: t.dueDate ? t.dueDate.slice(0, 10) : "—",
      weight: t.weight !== null && t.weight !== undefined ? `${t.weight}%` : "—",
      cost: t.cost !== null && t.cost !== undefined ? t.cost : "—",
    });
    row.eachCell((cell) => {
      cell.font = { name: "Cairo", size: 10 };
      cell.alignment = { vertical: "middle", horizontal: "right", wrapText: true };
    });
  }

  const raw = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer),
    filename: `tasks-${new Date().toISOString().slice(0, 10)}.xlsx`,
  };
}
