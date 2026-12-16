import ExcelJS from "exceljs";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import {
  type Actor,
  type PlanAccess,
  canViewTask,
  computePlanAccess,
  getPlanWithAccess,
  getRunWithAccess,
  memberPlanTaskWhere,
  planListWhere,
  projectListWhere,
} from "./accessService";
import { memberSelect, toMember } from "./orgHelpers";
import {
  buildSheet,
  computeSheetSummary,
  type SheetGoalInput,
  type SheetResult,
  type SheetRow,
  type SheetTaskInput,
} from "./sheetBuilder";

// ——————————————————————————————————————————————
// sheetService — بيانات «الجدول الشامل» للخطة وتصديرها إلى Excel
// ——————————————————————————————————————————————

export interface SheetFilters {
  q?: string;
  planId?: string;
  departmentId?: string;
  assignee?: string;
  status?: string;
  importance?: string;
  start?: string;
  end?: string;
  /** مرجع الهدف (source=swot|pest|porter|management|kpi) */
  source?: string;
  /** معامل توافقي للروابط المحفوظة قديماً */
  tool?: string;
  page?: number;
  limit?: number;
}

const memberBrief = (m: Parameters<typeof toMember>[0] | null | undefined) =>
  m ? { id: m.id, name: toMember(m).name } : null;

export async function getPlanSheet(
  actor: Actor,
  planId: string,
  filters: SheetFilters = {}
): Promise<SheetResult> {
  try {
    const { plan, access } = await getPlanWithAccess(actor, planId);
    return applyFilters(await loadPlanSheet(actor, plan, access), filters);
  } catch (err) {
    if (!(err instanceof ApiError) || err.statusCode !== 404) throw err;
    let run: {
      id: string;
      title: string;
      toolSlug: string;
      output: string;
      departmentId: string | null;
      planId: string | null;
    } | null = null;
    if (actor.isAdmin) {
      const res = await getRunWithAccess(actor, planId, "view");
      run = res.run;
    } else {
      // للعضو: يُسمح بعرض خطة الأداة فقط إذا كان لديه مهام مسندة إليه أو معني بمتابعتها داخلها
      run = await prisma.toolRun.findFirst({
        where: { id: planId, workspaceId: actor.workspaceId },
        select: { id: true, title: true, toolSlug: true, output: true, departmentId: true, planId: true },
      });
      if (!run) throw ApiError.notFound("الخطة المطلوبة غير موجودة.");
    }
    if (run.planId) {
      try {
        const { plan, access } = await getPlanWithAccess(actor, run.planId);
        return applyFilters(await loadPlanSheet(actor, plan, access), filters);
      } catch {
        // Fallback to ToolRun's own goals & tasks
      }
    }
    const sheet = await loadToolRunSheet(actor, run);
    if (!actor.isAdmin && sheet.rows.length === 0) {
      throw ApiError.notFound("الخطة المطلوبة غير موجودة.");
    }
    return applyFilters(sheet, filters);
  }
}

export interface WorkspaceSheet {
  plan: null;
  /** قائمة بجميع الخطط المتاحة في مساحة العمل لاستخدامها في فلتر «الخطة» */
  availablePlans: { id: string; name: string }[];
  plans: {
    id: string;
    name: string;
    departmentId: string;
    departmentName: string;
    toolSlug?: string | null;
    sourceType?: "plan" | "tool";
    /** مراجع الأهداف الموجودة داخل هذه الخطة (مثل swot, management, kpi) */
    goalSources?: string[];
    canEditContent: boolean;
    members: { id: string; name: string }[];
  }[];
  rows: SheetRow[];
  totals: SheetResult["totals"];
  summary: {
    totalPlans: number;
    totalGoals: number;
    totalTasks: number;
    overdueTasks: number;
    avgProgress: number;
    totalBudget: number;
  };
  pagination: {
    page: number;
    limit: number;
    totalPlans: number;
    hasMore: boolean;
  };
  scope: "all" | "assigned";
  access: { canEditContent: boolean };
}

function buildToolRunGoalsAndTasks(run: {
  id: string;
  title: string;
  toolSlug: string;
  output: string;
}, customGoals: Array<{
  id: string;
  goalText: string;
  sourceType?: string | null;
  toolSlug?: string | null;
  referenceDetail?: string | null;
  department?: { id: string; name: string } | null;
  tasks: Array<{
    id: string;
    title: string;
    assignee: string | null;
    follower: string | null;
    dueDate: Date | null;
    priority: string | null;
    status: string | null;
    progress: number | null;
    weight: number | null;
    cost: number | null;
  }>;
}>) {
  const seenGoalTexts = new Set<string>();
  const goals: SheetGoalInput[] = [];
  const tasks: SheetTaskInput[] = [];
  const sourceRunRef = { id: run.id, title: run.title, toolSlug: run.toolSlug };
  const refType = run.toolSlug || "swot";
  let order = 0;
  let taskOrder = 0;

  for (const g of customGoals) {
    const normalized = g.goalText.trim();
    if (!normalized) continue;
    seenGoalTexts.add(normalized);
    const goalSrcType = g.sourceType || "tool";
    const goalToolSlug = goalSrcType === "tool" ? (g.toolSlug || run.toolSlug || "swot") : null;
    const goalRefType =
      goalSrcType === "custom"
        ? "custom"
        : goalSrcType === "management"
          ? "management"
          : goalSrcType === "kpi"
            ? "kpi"
            : goalToolSlug || refType;
    const goalRefDetail =
      g.referenceDetail ||
      (goalSrcType === "tool" ? run.title : goalSrcType === "kpi" ? normalized : null);

    goals.push({
      id: g.id,
      title: normalized,
      weight: 1,
      order: order++,
      status: "not_started",
      department: g.department ?? null,
      sourceType: goalSrcType,
      toolSlug: goalToolSlug,
      referenceType: goalRefType,
      referenceDetail: goalRefDetail,
      sourceRun: goalSrcType === "tool" ? sourceRunRef : null,
    });

    for (const t of g.tasks) {
      tasks.push({
        id: t.id,
        goalId: g.id,
        title: t.title,
        assigneeMemberId: null,
        assigneeName: t.assignee || null,
        followerMemberId: null,
        followerName: t.follower || null,
        assignee: t.assignee ? { id: t.assignee, name: t.assignee } : null,
        follower: t.follower ? { id: t.follower, name: t.follower } : null,
        dueDate: t.dueDate ?? null,
        priority: t.priority || "normal",
        status: t.status === "completed" ? "done" : t.status || "not_started",
        progress: t.progress ?? 0,
        weight: t.weight ?? null,
        cost: t.cost ?? null,
        need: null,
        party: null,
        order: taskOrder++,
      });
    }
  }

  if (run.toolSlug === "swot" && run.output) {
    try {
      const parsed = JSON.parse(run.output);
      const strategies = parsed?.strategies as Record<string, string[]> | undefined;
      if (strategies && typeof strategies === "object") {
        for (const key of ["so", "wo", "st", "wt"]) {
          const list = Array.isArray(strategies[key]) ? strategies[key] : [];
          list.forEach((rawText, idx) => {
            const text = typeof rawText === "string" ? rawText.trim() : "";
            if (!text || seenGoalTexts.has(text)) return;
            seenGoalTexts.add(text);
            goals.push({
              id: `strategy-${key}-${idx}`,
              title: text,
              weight: 1,
              order: order++,
              status: "not_started",
              sourceType: "tool",
              toolSlug: run.toolSlug || "swot",
              referenceType: refType,
              referenceDetail: run.title,
              sourceRun: sourceRunRef,
            });
          });
        }
      }
    } catch {
      // تجاهل أخطاء تحليل JSON
    }
  }

  return { goals, tasks };
}

/**
 * الجدول المجمّع لكل الخطط في كل الأقسام التي يراها المستخدم — باستعلامات مجمّعة (بدون N+1)
 * مع دعم ترقيم الصفحات بالخطط وحساب بطاقات الملخص عبر جميع الخطط المطابقة.
 */
export async function getWorkspaceSheet(
  actor: Actor,
  filters: SheetFilters = {}
): Promise<WorkspaceSheet> {
  const [plans, toolRuns] = await Promise.all([
    prisma.plan.findMany({
      where: planListWhere(actor),
      include: {
        members: { select: { workspaceMemberId: true, role: true } },
        department: { select: { id: true, name: true } },
      },
      orderBy: [{ department: { name: "asc" } }, { createdAt: "asc" }],
    }),
    prisma.toolRun.findMany({
      where: actor.isAdmin ? projectListWhere(actor) : { workspaceId: actor.workspaceId },
      select: {
        id: true,
        workspaceId: true,
        userId: true,
        departmentId: true,
        planId: true,
        toolSlug: true,
        title: true,
        output: true,
        visibility: true,
        createdAt: true,
        updatedAt: true,
        department: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const planIds = plans.map((p) => p.id);
  const planIdSet = new Set(planIds);
  const standaloneRuns = toolRuns.filter((r) => !r.planId || !planIdSet.has(r.planId));
  const standaloneRunIds = standaloneRuns.map((r) => r.id);

  // استعلامات مجمّعة لتجنب مشكلة N+1
  const [allPlanTasks, allPlanGoals, allPlanMembers, allCustomGoals] = await Promise.all([
    planIds.length > 0
      ? prisma.planTask.findMany({
          where: { planId: { in: planIds } },
          include: { assignee: { select: memberSelect }, follower: { select: memberSelect } },
        })
      : Promise.resolve([]),
    planIds.length > 0
      ? prisma.planGoal.findMany({
          where: { planId: { in: planIds } },
          include: {
            sourceRun: { select: { id: true, title: true, toolSlug: true } },
            department: { select: { id: true, name: true } },
          },
        })
      : Promise.resolve([]),
    planIds.length > 0
      ? prisma.planMember.findMany({
          where: { planId: { in: planIds } },
          include: { workspaceMember: { select: memberSelect } },
        })
      : Promise.resolve([]),
    standaloneRunIds.length > 0
      ? prisma.swotCustomGoal.findMany({
          where: { swotAnalysisId: { in: standaloneRunIds } },
          orderBy: { createdAt: "asc" },
          include: {
            department: { select: { id: true, name: true } },
            tasks: { orderBy: [{ taskIndex: "asc" }] },
          },
        })
      : Promise.resolve([]),
  ]);

  const tasksByPlan = new Map<string, typeof allPlanTasks>();
  for (const t of allPlanTasks) {
    if (!t.planId) continue; // المهام المستقلة لا تتبع خطة
    const arr = tasksByPlan.get(t.planId) ?? [];
    arr.push(t);
    tasksByPlan.set(t.planId, arr);
  }
  const goalsByPlan = new Map<string, typeof allPlanGoals>();
  for (const g of allPlanGoals) {
    const arr = goalsByPlan.get(g.planId) ?? [];
    arr.push(g);
    goalsByPlan.set(g.planId, arr);
  }
  const membersByPlan = new Map<string, typeof allPlanMembers>();
  for (const m of allPlanMembers) {
    const arr = membersByPlan.get(m.planId) ?? [];
    arr.push(m);
    membersByPlan.set(m.planId, arr);
  }
  const customGoalsByRun = new Map<string, typeof allCustomGoals>();
  for (const cg of allCustomGoals) {
    const arr = customGoalsByRun.get(cg.swotAnalysisId) ?? [];
    arr.push(cg);
    customGoalsByRun.set(cg.swotAnalysisId, arr);
  }

  let seesAll = false;
  const availablePlans: { id: string; name: string }[] = [];
  const planEntries: Array<{
    meta: WorkspaceSheet["plans"][number];
    rows: SheetRow[];
  }> = [];

  for (const plan of plans) {
    const access = computePlanAccess(actor, plan);

    const rawTasks = (tasksByPlan.get(plan.id) ?? []).filter((t) =>
      actor.isAdmin
        ? true
        : canViewTask(actor, {
            assigneeMemberId: t.assigneeMemberId,
            assigneeName: t.assigneeName || (t.assignee ? toMember(t.assignee).name : null),
            followerMemberId: t.followerMemberId,
            followerName: t.followerName || (t.follower ? toMember(t.follower).name : null),
          })
    );
    if (!actor.isAdmin && rawTasks.length === 0) continue;
    const effectiveAccess: PlanAccess = actor.isAdmin
      ? access
      : { canView: true, canEditContent: false, canManage: false, planRole: access.planRole };
    const visibleGoalIds = new Set(rawTasks.map((t) => t.goalId).filter((id): id is string => Boolean(id)));
    const rawGoals = (goalsByPlan.get(plan.id) ?? []).filter((g) =>
      effectiveAccess.canManage ? true : visibleGoalIds.has(g.id)
    );

    const goals: SheetGoalInput[] = rawGoals.map((g) => ({
      id: g.id,
      title: g.title,
      weight: g.weight,
      order: g.order,
      status: g.status,
      department: g.department ?? null,
      sourceType: (g as any).sourceType ?? null,
      toolSlug: (g as any).toolSlug ?? null,
      referenceType: g.referenceType,
      referenceDetail: g.referenceDetail,
      sourceRun: g.sourceRun,
    }));

    const tasks: SheetTaskInput[] = rawTasks.map((t) => ({
      id: t.id,
      goalId: t.goalId,
      title: t.title,
      assigneeMemberId: t.assigneeMemberId,
      assigneeName: t.assigneeName,
      followerMemberId: t.followerMemberId,
      followerName: t.followerName,
      assignee: memberBrief(t.assignee),
      follower: memberBrief(t.follower),
      dueDate: t.dueDate,
      priority: t.priority,
      status: t.status,
      progress: t.progress,
      weight: t.weight,
      cost: t.cost,
      need: t.need,
      party: t.party,
      order: t.order,
    }));

    const built = buildSheet({
      actor,
      access: effectiveAccess,
      plan: {
        id: plan.id,
        name: plan.name,
        status: plan.status,
        department: plan.department ?? { id: plan.departmentId || "", name: "—" },
      },
      goals,
      tasks,
    });
    if (built.rows.length === 0) continue;
    if (effectiveAccess.canManage) seesAll = true;
    availablePlans.push({ id: plan.id, name: plan.name });

    const toolSlug =
      goals.find((g) => g.sourceRun?.toolSlug || g.toolSlug)?.sourceRun?.toolSlug ??
      goals.find((g) => g.toolSlug)?.toolSlug ??
      null;
    const goalSources = Array.from(new Set(built.rows.map((r) => r.source).filter(Boolean)));

    const filteredPlan = applyFilters(built, filters);
    if (filteredPlan.rows.length === 0) continue;

    const members = effectiveAccess.canEditContent
      ? (membersByPlan.get(plan.id) ?? []).map((m) => ({
          id: m.workspaceMember.id,
          name: toMember(m.workspaceMember).name,
        }))
      : [];

    planEntries.push({
      meta: {
        id: plan.id,
        name: plan.name,
        departmentId: plan.department?.id ?? plan.departmentId ?? "",
        departmentName: plan.department?.name ?? "—",
        toolSlug,
        sourceType: "plan",
        goalSources,
        canEditContent: effectiveAccess.canEditContent,
        members,
      },
      rows: filteredPlan.rows,
    });
  }

  for (const run of standaloneRuns) {
    const { goals, tasks } = buildToolRunGoalsAndTasks(run, customGoalsByRun.get(run.id) ?? []);
    const toolRunAccess: PlanAccess = {
      canView: true,
      canEditContent: actor.isAdmin,
      canManage: actor.isAdmin,
      planRole: null,
    };

    const built = buildSheet({
      actor,
      access: toolRunAccess,
      plan: {
        id: run.id,
        name: run.title,
        status: "active",
        department: run.department ?? { id: run.departmentId ?? "", name: "—" },
      },
      goals,
      tasks,
    });
    if (built.rows.length === 0) continue;
    availablePlans.push({ id: run.id, name: run.title });

    const goalSources = Array.from(new Set(built.rows.map((r) => r.source).filter(Boolean)));

    const filteredRun = applyFilters(built, filters);
    if (filteredRun.rows.length === 0) continue;
    if (toolRunAccess.canManage) seesAll = true;

    planEntries.push({
      meta: {
        id: run.id,
        name: run.title,
        departmentId: run.department?.id ?? run.departmentId ?? "",
        departmentName: run.department?.name ?? "—",
        toolSlug: run.toolSlug,
        sourceType: "tool",
        goalSources,
        canEditContent: actor.isAdmin,
        members: [],
      },
      rows: filteredRun.rows,
    });
  }

  // حساب ملخص الإحصائيات عبر جميع الخطط المطابقة قبل الترقيم
  const allFilteredRows = planEntries.flatMap((e) => e.rows);
  const allGoalIds = new Set<string>();
  const goalProgressList: number[] = [];
  let totalTasks = 0;
  let overdueTasks = 0;
  let totalBudget = 0;

  for (const r of allFilteredRows) {
    if (r.goalId && !allGoalIds.has(`${r.planId}:${r.goalId}`)) {
      allGoalIds.add(`${r.planId}:${r.goalId}`);
      goalProgressList.push(Number(r.goalProgress || 0));
    }
    if (r.taskId) {
      totalTasks += 1;
      if (r.status === "overdue") overdueTasks += 1;
      totalBudget += Number(r.budget ?? 0);
    }
  }

  const avgProgress =
    goalProgressList.length > 0
      ? Math.round(goalProgressList.reduce((s, v) => s + v, 0) / goalProgressList.length)
      : 0;

  const totalMatchingPlans = planEntries.length;
  const page = Math.max(1, filters.page ?? 1);
  const limit = filters.limit && filters.limit > 0 ? Math.min(filters.limit, 100) : totalMatchingPlans || 20;
  const slicedEntries =
    filters.limit && filters.limit > 0
      ? planEntries.slice(0, page * limit)
      : planEntries;

  const paginatedRows: SheetRow[] = [];
  let offset = 0;
  for (const entry of slicedEntries) {
    if (entry.rows.length === 0) continue;
    const maxGroup = Math.max(...entry.rows.map((r) => r.groupIndex));
    for (const r of entry.rows) {
      paginatedRows.push({ ...r, groupIndex: r.groupIndex + offset });
    }
    offset += maxGroup + 1;
  }

  const planMetas = slicedEntries.map((e) => e.meta);

  return {
    plan: null,
    availablePlans,
    plans: planMetas,
    rows: paginatedRows,
    totals: {
      budget: totalBudget,
      rows: paginatedRows.length,
      goals: allGoalIds.size,
    },
    summary: {
      totalPlans: totalMatchingPlans,
      totalGoals: allGoalIds.size,
      totalTasks,
      overdueTasks,
      avgProgress,
      totalBudget,
    },
    pagination: {
      page,
      limit,
      totalPlans: totalMatchingPlans,
      hasMore: slicedEntries.length < totalMatchingPlans,
    },
    scope: seesAll ? "all" : "assigned",
    access: { canEditContent: planMetas.some((p) => p.canEditContent) },
  };
}

async function loadPlanSheet(
  actor: Actor,
  plan: { id: string; name: string; status: string; departmentId: string },
  access: PlanAccess,
  knownDepartment?: { id: string; name: string }
): Promise<SheetResult> {
  const planId = plan.id;
  const department =
    knownDepartment ??
    (plan.departmentId
      ? await prisma.department.findUnique({
          where: { id: plan.departmentId },
          select: { id: true, name: true },
        })
      : null) ??
    { id: plan.departmentId || "", name: "—" };

  // الفلترة عند الاستعلام نفسه: الصفوف غير المصرّح بها لا تُحمَّل أصلاً
  const rawTasks = await prisma.planTask.findMany({
    where: {
      planId,
      ...(access.canManage ? {} : memberPlanTaskWhere(actor)),
    },
    include: {
      assignee: { select: memberSelect },
      follower: { select: memberSelect },
    },
  });

  const visibleGoalIds = Array.from(
    new Set(rawTasks.map((t) => t.goalId).filter((id): id is string => Boolean(id)))
  );

  const rawGoals = await prisma.planGoal.findMany({
    where: {
      planId,
      ...(access.canManage ? {} : { id: { in: visibleGoalIds } }),
    },
    include: {
      sourceRun: { select: { id: true, title: true, toolSlug: true } },
      department: { select: { id: true, name: true } },
    },
  });

  const goals: SheetGoalInput[] = rawGoals.map((g) => ({
    id: g.id,
    title: g.title,
    weight: g.weight,
    order: g.order,
    status: g.status,
    department: g.department ?? null,
    sourceType: (g as any).sourceType ?? null,
    toolSlug: (g as any).toolSlug ?? null,
    referenceType: g.referenceType,
    referenceDetail: g.referenceDetail,
    sourceRun: g.sourceRun,
  }));

  const tasks: SheetTaskInput[] = rawTasks.map((t) => ({
    id: t.id,
    goalId: t.goalId,
    title: t.title,
    assigneeMemberId: t.assigneeMemberId,
    assigneeName: t.assigneeName,
    followerMemberId: t.followerMemberId,
    followerName: t.followerName,
    assignee: memberBrief(t.assignee),
    follower: memberBrief(t.follower),
    dueDate: t.dueDate,
    priority: t.priority,
    status: t.status,
    progress: t.progress,
    weight: t.weight,
    cost: t.cost,
    need: t.need,
    party: t.party,
    order: t.order,
  }));

  return buildSheet({
    actor,
    access,
    plan: { id: plan.id, name: plan.name, status: plan.status, department },
    goals,
    tasks,
  });
}

async function loadToolRunSheet(
  actor: Actor,
  run: { id: string; title: string; toolSlug: string; output: string; departmentId: string | null }
): Promise<SheetResult> {
  const department = run.departmentId
    ? (await prisma.department.findUnique({
        where: { id: run.departmentId },
        select: { id: true, name: true },
      })) ?? { id: run.departmentId, name: "—" }
    : { id: "", name: "—" };

  const customGoals = await prisma.swotCustomGoal.findMany({
    where: { swotAnalysisId: run.id },
    orderBy: { createdAt: "asc" },
    include: {
      department: { select: { id: true, name: true } },
      tasks: { orderBy: [{ taskIndex: "asc" }] },
    },
  });

  const { goals, tasks } = buildToolRunGoalsAndTasks(run, customGoals);

  const toolRunAccess: PlanAccess = {
    canView: true,
    canEditContent: actor.isAdmin,
    canManage: actor.isAdmin,
    planRole: null,
  };

  return buildSheet({
    actor,
    access: toolRunAccess,
    plan: { id: run.id, name: run.title, status: "active", department },
    goals,
    tasks,
  });
}

/**
 * فلاتر العرض تُطبَّق بعد الصلاحيات، وتُعاد أرقام المجاميع على ما يبقى ظاهراً
 * حتى يطابق «مجموع الموازنة» الصفوف المعروضة والمُصدَّرة.
 */
export function applyFilters<T extends { rows: SheetRow[]; totals: SheetResult["totals"] }>(
  sheet: T,
  f: SheetFilters
): T {
  const q = f.q?.trim().toLowerCase();
  const sourceFilter = (f.source || f.tool)?.trim().toLowerCase();
  const startBoundary = f.start ? new Date(`${f.start}T00:00:00.000`).getTime() : null;
  const endBoundary = f.end ? new Date(`${f.end}T23:59:59.999`).getTime() : null;

  const rows = sheet.rows.filter((r) => {
    if (f.planId && r.planId !== f.planId) return false;
    if (f.departmentId && r.departmentId !== f.departmentId) return false;
    if (f.status && r.status !== f.status) return false;
    if (f.importance && r.importance !== f.importance) return false;
    if (f.assignee && r.assignee?.id !== f.assignee && r.assigneeName !== f.assignee) return false;
    if (sourceFilter && sourceFilter !== "all") {
      const rowSrc = (r.source || r.toolSlug || r.referenceType || "").toLowerCase();
      if (sourceFilter === "custom") {
        if (r.sourceType !== "custom" && rowSrc !== "custom" && r.referenceType !== "custom") {
          return false;
        }
      } else if (sourceFilter.startsWith("custom:")) {
        const targetCustom = sourceFilter.slice("custom:".length).trim().replace(/\s+/g, " ");
        const rowCustom = (r.referenceDetail || "").trim().replace(/\s+/g, " ").toLowerCase();
        if (
          (r.sourceType !== "custom" && rowSrc !== "custom" && r.referenceType !== "custom") ||
          rowCustom !== targetCustom
        ) {
          return false;
        }
      } else if (sourceFilter === "management") {
        if (r.sourceType !== "management" && rowSrc !== "management" && r.referenceType !== "need") {
          return false;
        }
      } else if (sourceFilter === "kpi") {
        if (r.sourceType !== "kpi" && rowSrc !== "kpi" && r.referenceType !== "kpi") {
          return false;
        }
      } else {
        if (r.sourceType !== "tool" || (r.toolSlug?.toLowerCase() !== sourceFilter && rowSrc !== sourceFilter)) {
          return false;
        }
      }
    }
    if (startBoundary !== null || endBoundary !== null) {
      if (!r.dueDate) return false;
      const dueTs = new Date(r.dueDate).getTime();
      if (Number.isNaN(dueTs)) return false;
      if (startBoundary !== null && !Number.isNaN(startBoundary) && dueTs < startBoundary) return false;
      if (endBoundary !== null && !Number.isNaN(endBoundary) && dueTs > endBoundary) return false;
    }
    if (q) {
      const refLabel =
        (r.referenceType && REF_LABEL[r.referenceType]) ||
        (r.source && REF_LABEL[r.source]) ||
        (r.sourceType === "management"
          ? "الإدارة"
          : r.sourceType === "kpi"
            ? "KPI"
            : r.sourceType === "custom"
              ? "أخرى / مخصص"
              : "");
      const hay = [
        r.goalTitle,
        r.meansTitle,
        refLabel,
        r.source,
        r.referenceType,
        r.referenceDetail,
        r.assigneeName,
        r.followerName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // إعادة حساب التجميع بعد الفلترة (rowSpan يجب أن يطابق الصفوف الباقية)
  const sizes = new Map<number, number>();
  rows.forEach((r) => sizes.set(r.groupIndex, (sizes.get(r.groupIndex) ?? 0) + 1));
  const seen = new Set<number>();
  const regrouped: SheetRow[] = rows.map((r) => {
    const start = !seen.has(r.groupIndex);
    seen.add(r.groupIndex);
    return { ...r, isGroupStart: start, groupSize: sizes.get(r.groupIndex) ?? 1 };
  });

  const summary = computeSheetSummary(regrouped);

  return {
    ...sheet,
    rows: regrouped,
    totals: {
      budget: summary.totalBudget,
      rows: regrouped.length,
      goals: summary.totalGoals,
    },
    summary,
  };
}

const REF_LABEL: Record<string, string> = {
  kpi: "KPI",
  management: "الإدارة",
  custom: "أخرى / مخصص",
  swot: "تحليل SWOT",
  pest: "تحليل PEST",
  porter: "تحليل قوى بورتر الخمس",
  "feasibility-study": "دراسة الجدوى الذكية",
  need: "الإدارة",
};
const STATUS_LABEL: Record<string, string> = {
  completed: "أنجزت",
  overdue: "متأخرة",
  in_progress: "قيد الإنجاز",
  not_started: "لم تبدأ",
};
const IMPORTANCE_LABEL: Record<string, string> = { normal: "عادية", medium: "متوسطة", high: "عالية" };

const HEADERS = [
  "الإدارة / القسم",
  "الهدف",
  "مرجع الهدف",
  "تفصيل المرجع",
  "المهمة",
  "وزنها النسبي",
  "المسؤول",
  "المعني بالمتابعة",
  "الأهمية",
  "الحالة",
  "نسبة الإنجاز",
  "نسبة إنجاز الهدف",
  "الموازنة",
];

const GROUP_COLORS = ["FFF3F9D2", "FFD9F0DF", "FFD6EAF8", "FFFDE8D4", "FFEADCF4", "FFFCE4E4"];

/** ملف xlsx يطابق الجدول الظاهر للمستخدم تماماً (نفس الصفوف والترتيب والمجموع) */
export async function exportPlanSheet(
  actor: Actor,
  planId: string | null,
  filters: SheetFilters = {}
): Promise<{ buffer: Buffer; filename: string }> {
  const sheet = planId
    ? await getPlanSheet(actor, planId, filters)
    : await getWorkspaceSheet(actor, filters);

  const includePlanCol = planId === null;
  const hasDepartment = sheet.rows.some((r) =>
    Boolean(r.departmentName && r.departmentName.trim() !== "" && r.departmentName.trim() !== "—")
  );
  const baseHeaders = hasDepartment ? HEADERS : HEADERS.slice(1);
  const headers = includePlanCol ? ["الخطة", ...baseHeaders] : baseHeaders;
  const colOffset = (hasDepartment ? 0 : -1) + (includePlanCol ? 1 : 0);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("الخطة التشغيلية", {
    views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }],
  });

  ws.columns = headers.map((h, i) => ({
    header: h,
    key: String(i),
    width: i === 1 + colOffset || i === 4 + colOffset ? 30 : 16,
  }));

  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  head.height = 28;
  head.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } };
  });

  for (const r of sheet.rows) {
    const rowValues = [
      ...(includePlanCol ? [r.planName || "—"] : []),
      ...(hasDepartment ? [r.departmentName && r.departmentName.trim() !== "" ? r.departmentName : "—"] : []),
      r.goalTitle ?? "",
      (r.referenceType && REF_LABEL[r.referenceType]) ||
        (r.source && REF_LABEL[r.source]) ||
        (r.sourceType === "management"
          ? "الإدارة"
          : r.sourceType === "kpi"
            ? "KPI"
            : r.sourceType === "custom"
              ? "أخرى / مخصص"
              : ""),
      r.referenceDetail ?? "",
      r.meansTitle ?? "",
      r.weight === null ? "" : r.weight / 100,
      r.assigneeName ?? "",
      r.followerName ?? "",
      r.importance ? IMPORTANCE_LABEL[r.importance] : "",
      r.status ? STATUS_LABEL[r.status] : "",
      r.progress === null ? "" : r.progress / 100,
      r.goalProgress / 100,
      r.budget === null ? "" : r.budget,
    ];
    const row = ws.addRow(rowValues);
    const color = GROUP_COLORS[r.groupIndex % GROUP_COLORS.length];
    row.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    row.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: color } };
      c.border = {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin" },
        right: { style: "thin" },
      };
    });
    row.getCell(6 + colOffset).numFmt = "0%";
    row.getCell(11 + colOffset).numFmt = "0%";
    row.getCell(12 + colOffset).numFmt = "0%";
    row.getCell(13 + colOffset).numFmt = "#,##0";
  }

  // الدمج الرأسي لخلايا المجموعة (الخطة/القسم/المرجع/التفصيل/الهدف/نسبة الهدف)
  let cursor = 2;
  const baseMergeCols = hasDepartment ? [1, 2, 3, 4, 12] : [1, 2, 3, 11];
  const mergeCols = includePlanCol
    ? [1, ...baseMergeCols.map((c) => c + 1)]
    : baseMergeCols;
  for (const r of sheet.rows) {
    if (r.isGroupStart && r.groupSize > 1) {
      for (const col of mergeCols) ws.mergeCells(cursor, col, cursor + r.groupSize - 1, col);
    }
    cursor++;
  }

  const totalCols = headers.length;
  const total = ws.addRow(Array(totalCols).fill(""));
  total.getCell(1).value = "مجموع الموازنة";
  total.getCell(totalCols).value = sheet.totals.budget;
  total.getCell(totalCols).numFmt = "#,##0";
  total.font = { bold: true };
  total.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD1FAE5" } };
    c.alignment = { horizontal: "center" };
  });
  ws.mergeCells(total.number, 1, total.number, totalCols - 1);

  const out = await wb.xlsx.writeBuffer();
  return { buffer: Buffer.from(out as ArrayBuffer), filename: `plan-${planId ?? "all"}.xlsx` };
}
