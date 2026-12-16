import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";
import {
  type Actor,
  type PlanAccess,
  assertCanCreatePlanIn,
  canUpdateTaskProgress,
  computePlanAccess,
  getPlanWithAccess,
  getRunWithAccess,
  isTaskAssignee,
  isTaskFollower,
  memberPlanTaskWhere,
  planListWhere,
  projectListWhere,
} from "./accessService";
import {
  assertWorkspaceMembers,
  goalProgress,
  isOverdue,
  memberSelect,
  parseDate,
  toMember,
  weightedProgress,
} from "./orgHelpers";

// ——————————————————————————————————————————————
// planService — الخطط وفرقها وأهدافها ومهامها
// ——————————————————————————————————————————————

export const PLAN_STATUSES = ["draft", "active", "on_hold", "completed", "archived"] as const;
export const PLAN_ROLES = ["lead", "contributor", "viewer"] as const;
export const GOAL_STATUSES = ["not_started", "in_progress", "completed"] as const;
export const TASK_STATUSES = ["todo", "in_progress", "review", "done"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;

type PlanRole = (typeof PLAN_ROLES)[number];

export interface PlanMemberInput {
  memberId: string;
  role?: PlanRole;
}

export interface PlanInput {
  departmentId?: string;
  name?: string;
  description?: string | null;
  status?: string;
  startDate?: string | null;
  endDate?: string | null;
  members?: PlanMemberInput[];
  goals?: { title: string; description?: string }[];
}

const oneOf = <T extends readonly string[]>(list: T, value: unknown, fallback: T[number]) =>
  (list as readonly string[]).includes(value as string) ? (value as T[number]) : fallback;

function cleanPlanMembers(members: PlanMemberInput[] = []) {
  const map = new Map<string, PlanRole>();
  for (const m of members) {
    if (!m?.memberId) continue;
    map.set(m.memberId, oneOf(PLAN_ROLES, m.role, "contributor"));
  }
  return Array.from(map, ([memberId, role]) => ({ memberId, role }));
}

function assertDates(start?: Date | null, end?: Date | null) {
  if (start && end && end.getTime() < start.getTime()) {
    throw ApiError.invalidInput("تاريخ نهاية الخطة يجب أن يكون بعد تاريخ بدايتها.");
  }
}

const departmentBrief = { select: { id: true, name: true, color: true, icon: true } } as const;

// ——————————————————————————————————————————————
// Plans
// ——————————————————————————————————————————————

function summarizePlan(
  actor: Actor,
  plan: {
    id: string;
    workspaceId: string;
    departmentId: string;
    name: string;
    description: string | null;
    status: string;
    startDate: Date | null;
    endDate: Date | null;
    createdAt: Date;
    updatedAt: Date;
    department: { id: string; name: string; color: string; icon: string };
    members: { workspaceMemberId: string; role: string; workspaceMember: Parameters<typeof toMember>[0] }[];
    goals: { id: string; status: string }[];
    tasks: { weight: number | null; progress: number; status: string; dueDate: Date | null }[];
    _count: { toolRuns: number };
  }
) {
  const access = computePlanAccess(actor, plan);
  const doneTasks = plan.tasks.filter((t) => t.status === "done").length;

  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    status: plan.status,
    startDate: plan.startDate,
    endDate: plan.endDate,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    department: plan.department,
    members: plan.members.map((m) => ({ ...toMember(m.workspaceMember), planRole: m.role })),
    stats: {
      goals: plan.goals.length,
      goalsCompleted: plan.goals.filter((g) => g.status === "completed").length,
      tasks: plan.tasks.length,
      tasksDone: doneTasks,
      tasksOverdue: plan.tasks.filter(isOverdue).length,
      projects: plan._count.toolRuns,
      progress: weightedProgress(plan.tasks),
    },
    access,
  };
}

function planInclude(actor: Actor) {
  const taskFilter = actor.isAdmin ? undefined : memberPlanTaskWhere(actor);
  return {
    department: departmentBrief,
    members: {
      where: actor.isAdmin ? undefined : { workspaceMemberId: actor.memberId },
      orderBy: [{ role: "asc" as const }, { createdAt: "asc" as const }],
      include: { workspaceMember: { select: memberSelect } },
    },
    goals: {
      where: actor.isAdmin ? undefined : { tasks: { some: memberPlanTaskWhere(actor) } },
      select: { id: true, status: true },
    },
    tasks: {
      where: taskFilter,
      select: { weight: true, progress: true, status: true, dueDate: true },
    },
    _count: { select: { toolRuns: { where: projectListWhere(actor) } } },
  };
}

export async function listPlans(
  actor: Actor,
  filters: { departmentId?: string; status?: string } = {}
) {
  const plans = await prisma.plan.findMany({
    where: {
      AND: [
        planListWhere(actor),
        filters.departmentId ? { departmentId: filters.departmentId } : {},
        filters.status ? { status: filters.status } : {},
      ],
    },
    orderBy: [{ updatedAt: "desc" }],
    include: planInclude(actor),
  });

  return plans.map((p) => summarizePlan(actor, p));
}

export async function getPlan(actor: Actor, id: string) {
  await getPlanWithAccess(actor, id);

  const plan = await prisma.plan.findUniqueOrThrow({
    where: { id },
    include: planInclude(actor),
  });

  return summarizePlan(actor, plan);
}

export async function createPlan(actor: Actor, input: PlanInput) {
  if (!input.departmentId) throw ApiError.invalidInput("اختر القسم الذي تتبع له الخطة.");

  const department = await prisma.department.findFirst({
    where: { id: input.departmentId, workspaceId: actor.workspaceId },
    select: { id: true },
  });
  if (!department) throw ApiError.notFound("القسم المختار غير موجود.");

  assertCanCreatePlanIn(actor, department.id);

  const name = input.name?.trim();
  if (!name) throw ApiError.invalidInput("اسم الخطة مطلوب.");

  const startDate = parseDate(input.startDate) ?? null;
  const endDate = parseDate(input.endDate) ?? null;
  assertDates(startDate, endDate);

  const members = cleanPlanMembers(input.members);
  // منشئ الخطة من غير المشرفين يُضاف قائداً تلقائياً — وإلا فقد إدارتها
  if (!actor.isAdmin && !members.some((m) => m.memberId === actor.memberId)) {
    members.unshift({ memberId: actor.memberId, role: "lead" });
  }
  await assertWorkspaceMembers(actor.workspaceId, members.map((m) => m.memberId));

  const goals = (input.goals ?? [])
    .map((g) => ({ title: g.title?.trim(), description: g.description?.trim() || null }))
    .filter((g): g is { title: string; description: string | null } => Boolean(g.title))
    .slice(0, 20);

  const plan = await prisma.plan.create({
    data: {
      workspaceId: actor.workspaceId,
      departmentId: department.id,
      name: name.slice(0, 120),
      description: input.description?.trim().slice(0, 2000) || null,
      status: oneOf(PLAN_STATUSES, input.status, "active"),
      startDate,
      endDate,
      createdById: actor.userId,
      members: {
        create: members.map((m) => ({ workspaceMemberId: m.memberId, role: m.role })),
      },
      goals: {
        create: goals.map((g, i) => ({
          title: g.title.slice(0, 200),
          description: g.description?.slice(0, 1000) ?? null,
          order: i,
          createdById: actor.userId,
        })),
      },
    },
    select: { id: true },
  });

  return getPlan(actor, plan.id);
}

function requireManage(access: PlanAccess) {
  if (!access.canManage) {
    throw ApiError.accessDenied("إدارة الخطة متاحة للمالك والمشرفين ورئيس القسم وقائد الخطة.");
  }
}

function requireEdit(access: PlanAccess) {
  if (!access.canEditContent) {
    throw ApiError.accessDenied("صلاحيتك في هذه الخطة لا تسمح بتعديل الأهداف والمهام.");
  }
}

export async function updatePlan(actor: Actor, id: string, input: PlanInput) {
  const { plan, access } = await getPlanWithAccess(actor, id);
  requireManage(access);

  const startDate = parseDate(input.startDate);
  const endDate = parseDate(input.endDate);
  assertDates(
    startDate === undefined ? plan.startDate : startDate,
    endDate === undefined ? plan.endDate : endDate
  );

  let departmentId: string | undefined;
  if (input.departmentId && input.departmentId !== plan.departmentId) {
    assertCanCreatePlanIn(actor, input.departmentId);
    const exists = await prisma.department.findFirst({
      where: { id: input.departmentId, workspaceId: actor.workspaceId },
      select: { id: true },
    });
    if (!exists) throw ApiError.notFound("القسم المختار غير موجود.");
    departmentId = exists.id;
  }

  const name = input.name?.trim();

  await prisma.$transaction(async (tx) => {
    await tx.plan.update({
      where: { id },
      data: {
        ...(name ? { name: name.slice(0, 120) } : {}),
        ...(input.description !== undefined
          ? { description: input.description?.trim().slice(0, 2000) || null }
          : {}),
        ...(input.status ? { status: oneOf(PLAN_STATUSES, input.status, plan.status as any) } : {}),
        ...(startDate !== undefined ? { startDate } : {}),
        ...(endDate !== undefined ? { endDate } : {}),
        ...(departmentId ? { departmentId } : {}),
      },
    });

    // نقل الخطة لقسم آخر ينقل مشاريعها معها
    if (departmentId) {
      await tx.toolRun.updateMany({ where: { planId: id }, data: { departmentId } });
    }
  });

  if (input.members) await setPlanMembers(actor, id, input.members);

  return getPlan(actor, id);
}

export async function setPlanMembers(actor: Actor, id: string, input: PlanMemberInput[]) {
  const { plan, access } = await getPlanWithAccess(actor, id);
  requireManage(access);

  const members = cleanPlanMembers(input);
  await assertWorkspaceMembers(actor.workspaceId, members.map((m) => m.memberId));

  // من يدير الخطة بصفته قائداً فقط لا يُخرج نفسه منها بالخطأ
  const managesOnlyAsLead =
    !actor.isAdmin && !actor.headOfDepartmentIds.includes(plan.departmentId);
  if (managesOnlyAsLead) {
    const self = members.find((m) => m.memberId === actor.memberId);
    if (!self || self.role !== "lead") {
      throw ApiError.invalidInput("لا يمكنك إزالة نفسك من قيادة الخطة.");
    }
  }

  await prisma.$transaction([
    prisma.planMember.deleteMany({
      where: { planId: id, workspaceMemberId: { notIn: members.map((m) => m.memberId) } },
    }),
    ...members.map((m) =>
      prisma.planMember.upsert({
        where: { planId_workspaceMemberId: { planId: id, workspaceMemberId: m.memberId } },
        create: { planId: id, workspaceMemberId: m.memberId, role: m.role },
        update: { role: m.role },
      })
    ),
  ]);

  return getPlan(actor, id);
}

export async function deletePlan(actor: Actor, id: string) {
  const { access } = await getPlanWithAccess(actor, id);
  requireManage(access);

  // المشاريع تبقى في القسم (SetNull على planId)
  await prisma.plan.delete({ where: { id } });
  return { message: "تم حذف الخطة. بقيت مشاريعها محفوظة في القسم." };
}

// ——————————————————————————————————————————————
// Goals
// ——————————————————————————————————————————————

export interface GoalInput {
  title?: string;
  description?: string | null;
  weight?: number;
  departmentId?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  status?: string;
  order?: number;
  sourceRunId?: string | null;
  sourceType?: "tool" | "management" | "kpi" | "custom" | string | null;
  toolSlug?: string | null;
  source?: string | null;
  referenceType?: string | null;
  referenceDetail?: string | null;
}

export const REFERENCE_TYPES = [
  "kpi",
  "management",
  "custom",
  "swot",
  "pest",
  "porter",
  "feasibility-study",
  "need",
] as const;

export const GOAL_SOURCE_TYPES = ["tool", "management", "kpi", "custom"] as const;

export const CUSTOM_SOURCE_MAX_LENGTH = 60;

/** تنظيف اسم المرجع المخصص: حذف المسافات الزائدة وتوحيد الفراغات الداخلية وقصّه لـ 60 حرفاً */
export function cleanCustomSourceLabel(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, CUSTOM_SOURCE_MAX_LENGTH).trim();
  return cleaned || null;
}

/**
 * يعيد التسمية المعتمدة للمرجع المخصص داخل مساحة العمل لمنع التكرار غير الحساس لحالة الأحرف.
 */
export async function resolveCanonicalCustomLabel(
  workspaceId: string,
  rawLabel: string
): Promise<string> {
  const cleaned = cleanCustomSourceLabel(rawLabel);
  if (!cleaned) {
    throw ApiError.invalidInput("اسم المرجع المخصص مطلوب.");
  }

  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    try {
      const rows = await prisma.$queryRawUnsafe<Array<{ label: string }>>(
        `SELECT label FROM (
           SELECT TRIM(pg.reference_detail) AS label
           FROM plan_goals pg
           INNER JOIN plans p ON p.id = pg.plan_id
           WHERE p.workspace_id = $1
             AND LOWER(COALESCE(pg.source_type, '')) = 'custom'
             AND pg.reference_detail IS NOT NULL
             AND TRIM(pg.reference_detail) <> ''
           UNION ALL
           SELECT TRIM(scg.reference_detail) AS label
           FROM swot_custom_goals scg
           INNER JOIN tool_runs tr ON tr.id = scg.swot_analysis_id
           WHERE tr.workspace_id = $1
             AND LOWER(COALESCE(scg.source_type, '')) = 'custom'
             AND scg.reference_detail IS NOT NULL
             AND TRIM(scg.reference_detail) <> ''
         ) existing
         WHERE LOWER(regexp_replace(label, '\\s+', ' ', 'g')) = LOWER($2)
         LIMIT 1`,
        workspaceId,
        cleaned
      );
      if (rows[0]?.label) {
        return cleanCustomSourceLabel(rows[0].label) || cleaned;
      }
    } catch {
      // fallback to cleaned value if DB query unavailable in unit tests
    }
  }

  return cleaned;
}

export function normalizeGoalSource(input: {
  sourceType?: string | null;
  toolSlug?: string | null;
  source?: string | null;
  referenceType?: string | null;
  sourceRunId?: string | null;
  runToolSlug?: string | null;
}): {
  sourceType: "tool" | "management" | "kpi" | "custom";
  toolSlug: string | null;
  referenceType: string | null;
} {
  const rawSource = (input.source || input.toolSlug || input.referenceType || "").trim().toLowerCase();
  const rawType = (input.sourceType || "").trim().toLowerCase();

  if (
    rawType === "custom" ||
    rawSource === "custom" ||
    rawSource.startsWith("custom:") ||
    (input.referenceType || "").trim().toLowerCase() === "custom"
  ) {
    return {
      sourceType: "custom",
      toolSlug: null,
      referenceType: "custom",
    };
  }
  if (rawType === "management" || rawSource === "management" || rawSource === "need") {
    return {
      sourceType: "management",
      toolSlug: null,
      referenceType: "management",
    };
  }
  if (rawType === "kpi" || rawSource === "kpi") {
    return {
      sourceType: "kpi",
      toolSlug: null,
      referenceType: "kpi",
    };
  }

  const slug =
    input.toolSlug?.trim().toLowerCase() ||
    input.runToolSlug?.trim().toLowerCase() ||
    (rawSource && !["tool", "management", "kpi", "custom", "need"].includes(rawSource) ? rawSource : "") ||
    "swot";

  const refType = (REFERENCE_TYPES as readonly string[]).includes(
    input.referenceType?.trim().toLowerCase() ?? ""
  )
    ? (input.referenceType!.trim().toLowerCase() as string)
    : slug;

  return {
    sourceType: "tool",
    toolSlug: slug,
    referenceType: refType,
  };
}

const taskSelectForGoal = {
  id: true,
  title: true,
  status: true,
  progress: true,
  weight: true,
  dueDate: true,
} as const;

export async function listGoals(actor: Actor, planId: string) {
  const { access } = await getPlanWithAccess(actor, planId);

  // الموظف العادي يرى أهدافاً فيها وسائل مسندة إليه فقط
  const goals = await prisma.planGoal.findMany({
    where: {
      planId,
      ...(access.canManage ? {} : { tasks: { some: memberTaskWhere(actor) } }),
    },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: {
      tasks: {
        where: access.canManage ? undefined : memberTaskWhere(actor),
        select: taskSelectForGoal,
      },
      sourceRun: { select: { id: true, title: true, toolSlug: true } },
    },
  });

  return goals.map((g) => ({
    id: g.id,
    title: g.title,
    description: g.description,
    weight: g.weight,
    dueDate: g.dueDate,
    status: g.status,
    order: g.order,
    sourceRun: g.sourceRun,
    sourceType: (g as any).sourceType ?? "tool",
    toolSlug: (g as any).toolSlug ?? g.sourceRun?.toolSlug ?? null,
    referenceType: g.referenceType,
    referenceDetail: g.referenceDetail,
    createdAt: g.createdAt,
    tasksCount: g.tasks.length,
    tasksDone: g.tasks.filter((t) => t.status === "done").length,
    progress: goalProgress(g),
  }));
}

async function assertRunInPlanScope(actor: Actor, runId: string | null | undefined) {
  if (!runId) return null;
  const { run } = await getRunWithAccess(actor, runId, "view");
  return { id: run.id, toolSlug: run.toolSlug, title: run.title };
}

export async function createGoal(actor: Actor, planId: string, input: GoalInput) {
  const { plan, access } = await getPlanWithAccess(actor, planId);
  requireEdit(access);

  const title = input.title?.trim();
  if (!title) throw ApiError.invalidInput("عنوان الهدف مطلوب.");

  const startDate = parseDate(input.startDate) ?? null;
  const dueDate = parseDate(input.dueDate) ?? null;
  if (startDate && dueDate && dueDate.getTime() < startDate.getTime()) {
    throw ApiError.invalidInput("تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو مساوياً له.");
  }

  const last = await prisma.planGoal.findFirst({
    where: { planId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const validatedRun = await assertRunInPlanScope(actor, input.sourceRunId);
  const srcMeta = normalizeGoalSource({
    sourceType: input.sourceType,
    toolSlug: input.toolSlug,
    source: input.source,
    referenceType: input.referenceType,
    sourceRunId: validatedRun?.id,
    runToolSlug: validatedRun?.toolSlug,
  });

  // توحيد حقل الإدارة / القسم: التحقق من departmentId واشتقاق تفصيل المرجع تلقائياً عند مرجع "الإدارة"
  let resolvedDeptId: string | null = input.departmentId?.trim() || null;
  let resolvedDeptName: string | null = null;
  if (resolvedDeptId) {
    const dept = await prisma.department.findFirst({
      where: { id: resolvedDeptId, workspaceId: actor.workspaceId },
      select: { id: true, name: true },
    });
    if (!dept) throw ApiError.notFound("القسم المختار غير موجود.");
    resolvedDeptId = dept.id;
    resolvedDeptName = dept.name;
  } else if (srcMeta.sourceType === "management" && plan.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: plan.departmentId },
      select: { id: true, name: true },
    });
    if (dept) {
      resolvedDeptId = dept.id;
      resolvedDeptName = dept.name;
    }
  }

  let detail: string | null = null;
  if (srcMeta.sourceType === "custom") {
    const rawCustom =
      input.referenceDetail ||
      (input.source?.startsWith("custom:") ? input.source.slice("custom:".length) : null);
    if (!cleanCustomSourceLabel(rawCustom)) {
      throw ApiError.invalidInput("اسم المرجع المخصص مطلوب.");
    }
    detail = await resolveCanonicalCustomLabel(actor.workspaceId, rawCustom!);
  } else if (srcMeta.sourceType === "management") {
    detail = resolvedDeptName || input.referenceDetail?.trim().slice(0, 300) || "الإدارة";
  } else {
    detail = input.referenceDetail?.trim().slice(0, 300) || null;
    if (!detail) {
      if (srcMeta.sourceType === "kpi") {
        detail = title.slice(0, 200);
      } else if (validatedRun?.title) {
        detail = validatedRun.title;
      }
    }
  }

  const goal = await prisma.planGoal.create({
    data: {
      planId,
      departmentId: resolvedDeptId,
      title: title.slice(0, 200),
      description: input.description?.trim().slice(0, 1000) || null,
      weight: Math.min(100, Math.max(1, Number(input.weight) || 1)),
      sourceType: srcMeta.sourceType,
      toolSlug: srcMeta.toolSlug,
      referenceType: srcMeta.referenceType,
      referenceDetail: detail,
      startDate,
      dueDate,
      status: oneOf(GOAL_STATUSES, input.status, "not_started"),
      order: (last?.order ?? -1) + 1,
      sourceRunId: srcMeta.sourceType === "tool" ? (validatedRun?.id ?? null) : null,
      createdById: actor.userId,
    },
    select: {
      id: true,
      departmentId: true,
      sourceType: true,
      toolSlug: true,
      referenceType: true,
      referenceDetail: true,
    },
  });

  return goal;
}

async function getGoalInPlan(planId: string, goalId: string) {
  const goal = await prisma.planGoal.findFirst({
    where: { id: goalId, planId },
    select: { id: true, startDate: true, dueDate: true, sourceType: true, departmentId: true },
  });
  if (!goal) throw ApiError.notFound("الهدف المطلوب غير موجود.");
  return goal;
}

export async function updateGoal(actor: Actor, planId: string, goalId: string, input: GoalInput) {
  const { access } = await getPlanWithAccess(actor, planId);
  requireEdit(access);
  const existing = await getGoalInPlan(planId, goalId);

  const title = input.title?.trim();
  const startDate = parseDate(input.startDate);
  const dueDate = parseDate(input.dueDate);
  const effectiveStart = startDate === undefined ? existing.startDate : startDate;
  const effectiveDue = dueDate === undefined ? existing.dueDate : dueDate;
  if (effectiveStart && effectiveDue && effectiveDue.getTime() < effectiveStart.getTime()) {
    throw ApiError.invalidInput("تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو مساوياً له.");
  }

  const hasSourceChange =
    input.sourceType !== undefined ||
    input.toolSlug !== undefined ||
    input.source !== undefined ||
    input.referenceType !== undefined;

  const validatedRun =
    input.sourceRunId !== undefined ? await assertRunInPlanScope(actor, input.sourceRunId) : undefined;

  const srcMeta = hasSourceChange
    ? normalizeGoalSource({
        sourceType: input.sourceType,
        toolSlug: input.toolSlug,
        source: input.source,
        referenceType: input.referenceType,
        sourceRunId: validatedRun?.id,
        runToolSlug: validatedRun?.toolSlug,
      })
    : null;

  const effectiveSourceType = srcMeta?.sourceType ?? existing.sourceType;

  let resolvedDeptId: string | null | undefined = undefined;
  let resolvedDeptName: string | null = null;
  if (input.departmentId !== undefined) {
    if (input.departmentId && input.departmentId.trim()) {
      const dept = await prisma.department.findFirst({
        where: { id: input.departmentId.trim(), workspaceId: actor.workspaceId },
        select: { id: true, name: true },
      });
      if (!dept) throw ApiError.notFound("القسم المختار غير موجود.");
      resolvedDeptId = dept.id;
      resolvedDeptName = dept.name;
    } else {
      resolvedDeptId = null;
    }
  } else if (effectiveSourceType === "management" && existing.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: existing.departmentId },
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
  } else if (effectiveSourceType === "management") {
    if (resolvedDeptName) {
      nextReferenceDetail = resolvedDeptName;
    }
  }

  return prisma.planGoal.update({
    where: { id: goalId },
    data: {
      ...(title ? { title: title.slice(0, 200) } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim().slice(0, 1000) || null }
        : {}),
      ...(input.weight !== undefined
        ? { weight: Math.min(100, Math.max(1, Number(input.weight) || 1)) }
        : {}),
      ...(resolvedDeptId !== undefined ? { departmentId: resolvedDeptId } : {}),
      ...(startDate !== undefined ? { startDate } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
      ...(input.status ? { status: oneOf(GOAL_STATUSES, input.status, "not_started") } : {}),
      ...(input.order !== undefined ? { order: Number(input.order) || 0 } : {}),
      ...(srcMeta
        ? {
            sourceType: srcMeta.sourceType,
            toolSlug: srcMeta.toolSlug,
            referenceType: srcMeta.referenceType,
          }
        : {}),
      ...(nextReferenceDetail !== undefined ? { referenceDetail: nextReferenceDetail } : {}),
      ...(validatedRun !== undefined
        ? { sourceRunId: validatedRun?.id ?? null }
        : {}),
    },
    select: { id: true, sourceType: true, toolSlug: true, referenceType: true, referenceDetail: true },
  });
}

export async function deleteGoal(actor: Actor, planId: string, goalId: string) {
  const { access } = await getPlanWithAccess(actor, planId);
  requireEdit(access);
  await getGoalInPlan(planId, goalId);

  // المهام تبقى في الخطة بلا هدف (SetNull) — حذف الهدف لا يمحو العمل
  await prisma.planGoal.delete({ where: { id: goalId } });
  return { message: "تم حذف الهدف." };
}

// ——————————————————————————————————————————————
// Tasks
// ——————————————————————————————————————————————

export interface TaskInput {
  goalId?: string | null;
  title?: string;
  description?: string | null;
  assigneeMemberId?: string | null;
  assigneeName?: string | null;
  dueDate?: string | null;
  priority?: string;
  status?: string;
  progress?: number;
  weight?: number;
  cost?: number;
  order?: number;
  followerMemberId?: string | null;
  followerName?: string | null;
  need?: string | null;
  party?: string | null;
}

/** شرط «الوسائل المسندة إليّ»: مسؤول أو معني بالمتابعة */
function memberTaskWhere(actor: Actor) {
  return memberPlanTaskWhere(actor);
}

export async function listTasks(
  actor: Actor,
  planId: string,
  filters: { goalId?: string; assignee?: string; status?: string } = {}
) {
  const { access } = await getPlanWithAccess(actor, planId);

  const tasks = await prisma.planTask.findMany({
    where: {
      planId,
      ...(access.canManage ? {} : memberTaskWhere(actor)),
      ...(filters.goalId ? { goalId: filters.goalId === "none" ? null : filters.goalId } : {}),
      ...(filters.assignee
        ? { assigneeMemberId: filters.assignee === "me" ? actor.memberId : filters.assignee }
        : {}),
      ...(filters.status ? { status: filters.status } : {}),
    },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: {
      assignee: { select: memberSelect },
      goal: { select: { id: true, title: true } },
    },
  });

  return tasks.map((t) => ({
    id: t.id,
    planId: t.planId,
    goal: t.goal,
    title: t.title,
    description: t.description,
    assignee: t.assignee ? toMember(t.assignee) : null,
    assigneeName: t.assigneeName || (t.assignee?.user?.name ?? null),
    followerName: t.followerName,
    followerMemberId: t.followerMemberId,
    need: t.need,
    party: t.party,
    dueDate: t.dueDate,
    priority: t.priority,
    status: t.status,
    progress: t.status === "done" ? 100 : t.progress,
    weight: t.weight,
    cost: t.cost,
    order: t.order,
    isOverdue: isOverdue(t),
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));
}

async function validateTaskRefs(actor: Actor, planId: string, input: TaskInput) {
  if (input.goalId) await getGoalInPlan(planId, input.goalId);
  if (input.assigneeMemberId) {
    await assertWorkspaceMembers(actor.workspaceId, [input.assigneeMemberId]);
  }
  if (input.followerMemberId) {
    await assertWorkspaceMembers(actor.workspaceId, [input.followerMemberId]);
  }
}

function normalizeStatusProgress(status: string | undefined, progress: number | undefined) {
  const out: { status?: string; progress?: number } = {};
  if (status) out.status = oneOf(TASK_STATUSES, status, "todo");
  if (progress !== undefined) out.progress = Math.min(100, Math.max(0, Math.round(Number(progress) || 0)));

  // تناسق الحالة والتقدّم: الإنجاز يعني 100%، والـ 100% تعني الإنجاز
  if (out.status === "done") out.progress = 100;
  else if (out.progress === 100 && !out.status) out.status = "done";
  else if (out.progress && out.progress > 0 && !out.status) out.status = "in_progress";
  return out;
}

function parseOptionalWeight(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    throw ApiError.invalidInput("الوزن النسبي يجب أن يكون بين 0 و 100.");
  }
  return Math.round(n);
}

function parseOptionalCost(raw: unknown): number | null {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const c = Number(raw);
  if (!Number.isFinite(c) || c < 0) {
    throw ApiError.invalidInput("التكلفة / الموازنة يجب أن تكون رقماً غير سالب.");
  }
  return c;
}

export async function createTask(actor: Actor, planId: string, input: TaskInput) {
  const { access } = await getPlanWithAccess(actor, planId);
  requireEdit(access);

  const title = input.title?.trim();
  if (!title) throw ApiError.invalidInput("عنوان المهمة مطلوب.");
  await validateTaskRefs(actor, planId, input);

  const last = await prisma.planTask.findFirst({
    where: { planId },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const sp = normalizeStatusProgress(input.status ?? "todo", input.progress ?? 0);

  let resolvedAssigneeName = input.assigneeName?.trim().slice(0, 120) || null;
  if (!resolvedAssigneeName && input.assigneeMemberId) {
    const member = await prisma.workspaceMember.findUnique({
      where: { id: input.assigneeMemberId },
      select: memberSelect,
    });
    if (member) resolvedAssigneeName = toMember(member).name;
  }

  let resolvedFollowerName = input.followerName?.trim().slice(0, 120) || null;
  if (!resolvedFollowerName && input.followerMemberId) {
    const member = await prisma.workspaceMember.findUnique({
      where: { id: input.followerMemberId },
      select: memberSelect,
    });
    if (member) resolvedFollowerName = toMember(member).name;
  }

  return prisma.planTask.create({
    data: {
      planId,
      goalId: input.goalId || null,
      title: title.slice(0, 200),
      description: input.description?.trim().slice(0, 2000) || null,
      assigneeMemberId: input.assigneeMemberId || null,
      assigneeName: resolvedAssigneeName,
      followerMemberId: input.followerMemberId || null,
      followerName: resolvedFollowerName,
      need: input.need?.trim().slice(0, 300) || null,
      party: input.party?.trim().slice(0, 300) || null,
      dueDate: parseDate(input.dueDate) ?? null,
      priority: oneOf(TASK_PRIORITIES, input.priority, "medium"),
      status: sp.status ?? "todo",
      progress: sp.progress ?? 0,
      weight: parseOptionalWeight(input.weight),
      cost: parseOptionalCost(input.cost),
      order: (last?.order ?? -1) + 1,
      createdById: actor.userId,
    },
    select: { id: true },
  });
}

export async function updateTask(actor: Actor, planId: string, taskId: string, input: TaskInput) {
  const { access } = await getPlanWithAccess(actor, planId);

  const task = await prisma.planTask.findFirst({
    where: { id: taskId, planId },
    select: {
      id: true,
      assigneeMemberId: true,
      assigneeName: true,
      followerMemberId: true,
      followerName: true,
    },
  });
  if (!task) throw ApiError.notFound("المهمة المطلوبة غير موجودة.");

  // المالك/المدير يعدّل كل الحقول؛ العضو المسؤول يحدّث الحالة والإنجاز فقط؛ المتابع يشاهد فقط
  if (!actor.isAdmin) {
    const ownership = {
      assigneeMemberId: task.assigneeMemberId,
      assigneeName: task.assigneeName,
      followerMemberId: task.followerMemberId,
      followerName: task.followerName,
    };
    const isAssignee = isTaskAssignee(actor, ownership);
    const isFollower = isTaskFollower(actor, ownership);
    if (!isAssignee && !isFollower) {
      throw ApiError.accessDenied("ليس لديك صلاحية الوصول إلى هذه المهمة.");
    }
    if (!isAssignee) {
      throw ApiError.accessDenied("المعني بالمتابعة يملك صلاحية المشاهدة فقط.");
    }
    if (!canUpdateTaskProgress(actor, ownership)) {
      throw ApiError.accessDenied("صلاحيتك لا تسمح بتعديل هذه المهمة.");
    }
    const providedKeys = Object.entries(input)
      .filter(([, value]) => value !== undefined)
      .map(([k]) => k);
    if (providedKeys.length === 0 || !providedKeys.every((k) => k === "status" || k === "progress")) {
      throw ApiError.accessDenied("يمكن للعضو تحديث حالة المهمة ونسبة إنجازها فقط.");
    }
  }

  await validateTaskRefs(actor, planId, input);

  const title = input.title?.trim();
  const dueDate = parseDate(input.dueDate);
  const sp = normalizeStatusProgress(input.status, input.progress);

  let nextAssigneeName: string | null | undefined =
    input.assigneeName !== undefined ? input.assigneeName?.trim().slice(0, 120) || null : undefined;
  if (input.assigneeMemberId !== undefined) {
    if (input.assigneeMemberId) {
      const member = await prisma.workspaceMember.findUnique({
        where: { id: input.assigneeMemberId },
        select: memberSelect,
      });
      if (member) nextAssigneeName = toMember(member).name;
    } else if (nextAssigneeName === undefined) {
      nextAssigneeName = null;
    }
  }

  return prisma.planTask.update({
    where: { id: taskId },
    data: {
      ...(input.goalId !== undefined ? { goalId: input.goalId || null } : {}),
      ...(title ? { title: title.slice(0, 200) } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim().slice(0, 2000) || null }
        : {}),
      ...(input.assigneeMemberId !== undefined
        ? { assigneeMemberId: input.assigneeMemberId || null }
        : {}),
      ...(nextAssigneeName !== undefined ? { assigneeName: nextAssigneeName } : {}),
      ...(input.followerMemberId !== undefined
        ? { followerMemberId: input.followerMemberId || null }
        : {}),
      ...(input.followerName !== undefined
        ? { followerName: input.followerName?.trim().slice(0, 120) || null }
        : {}),
      ...(input.need !== undefined ? { need: input.need?.trim().slice(0, 300) || null } : {}),
      ...(input.party !== undefined ? { party: input.party?.trim().slice(0, 300) || null } : {}),
      ...(dueDate !== undefined ? { dueDate } : {}),
      ...(input.priority ? { priority: oneOf(TASK_PRIORITIES, input.priority, "medium") } : {}),
      ...sp,
      ...(input.weight !== undefined ? { weight: parseOptionalWeight(input.weight) } : {}),
      ...(input.cost !== undefined ? { cost: parseOptionalCost(input.cost) } : {}),
      ...(input.order !== undefined ? { order: Number(input.order) || 0 } : {}),
    },
    select: { id: true },
  });
}

export async function deleteTask(actor: Actor, planId: string, taskId: string) {
  const { access } = await getPlanWithAccess(actor, planId);
  requireEdit(access);

  const { count } = await prisma.planTask.deleteMany({ where: { id: taskId, planId } });
  if (count === 0) throw ApiError.notFound("المهمة المطلوبة غير موجودة.");
  return { message: "تم حذف المهمة." };
}

// ——————————————————————————————————————————————
// Import — تحويل مخرجات أي أداة إلى أهداف ومهام
// ——————————————————————————————————————————————

export interface ImportGoalInput {
  title: string;
  description?: string | null;
  tasks?: {
    title: string;
    description?: string | null;
    dueDate?: string | null;
    priority?: string;
    weight?: number;
    cost?: number;
    assigneeName?: string | null;
    followerName?: string | null;
  }[];
}

/**
 * مرشّحات الاستيراد من مشروع.
 * SWOT يملك أهدافاً ومهام مخزّنة فتُعاد كما هي؛ بقية الأدوات تُعيد
 * قائمة فارغة وتعتمد الواجهة على اقتراح الذكاء الاصطناعي.
 */
export async function getGoalCandidates(actor: Actor, planId: string, runId: string) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("استيراد الأهداف متاح للمالك والمدير فقط.");
  }
  await getPlanWithAccess(actor, planId);
  const { run } = await getRunWithAccess(actor, runId, "view");

  if (run.toolSlug !== "swot") {
    return { source: "ai" as const, run: { id: run.id, title: run.title, toolSlug: run.toolSlug }, goals: [] };
  }

  const goals = await prisma.swotCustomGoal.findMany({
    where: { swotAnalysisId: run.id },
    orderBy: { createdAt: "asc" },
    include: { tasks: { orderBy: [{ taskIndex: "asc" }] } },
  });

  const priorityMap: Record<string, string> = { normal: "medium", medium: "medium", high: "high" };

  return {
    source: "stored" as const,
    run: { id: run.id, title: run.title, toolSlug: run.toolSlug },
    goals: goals.map((g) => ({
      title: g.goalText,
      description: null,
      tasks: g.tasks.map((t) => ({
        title: t.title,
        description: t.assignee ? `المسؤول المقترح: ${t.assignee}` : null,
        dueDate: t.dueDate.toISOString(),
        priority: priorityMap[t.priority] ?? "medium",
        weight: t.weight,
        cost: t.cost,
        assigneeName: t.assignee,
        followerName: t.follower,
      })),
    })),
  };
}

export async function importGoals(
  actor: Actor,
  planId: string,
  input: { sourceRunId?: string | null; goals: ImportGoalInput[] }
) {
  const { access } = await getPlanWithAccess(actor, planId);
  requireEdit(access);

  const validatedRun = await assertRunInPlanScope(actor, input.sourceRunId);
  const goals = (input.goals ?? []).filter((g) => g?.title?.trim()).slice(0, 30);
  if (goals.length === 0) throw ApiError.invalidInput("اختر هدفاً واحداً على الأقل للاستيراد.");

  const [lastGoal, lastTask] = await Promise.all([
    prisma.planGoal.findFirst({ where: { planId }, orderBy: { order: "desc" }, select: { order: true } }),
    prisma.planTask.findFirst({ where: { planId }, orderBy: { order: "desc" }, select: { order: true } }),
  ]);
  let goalOrder = (lastGoal?.order ?? -1) + 1;
  let taskOrder = (lastTask?.order ?? -1) + 1;

  await prisma.$transaction(
    goals.map((g) =>
      prisma.planGoal.create({
        data: {
          planId,
          title: g.title.trim().slice(0, 200),
          description: g.description?.trim().slice(0, 1000) || null,
          order: goalOrder++,
          sourceRunId: validatedRun?.id ?? null,
          sourceType: "tool",
          toolSlug: validatedRun?.toolSlug ?? "swot",
          referenceType: validatedRun?.toolSlug ?? "swot",
          referenceDetail: validatedRun?.title ?? null,
          createdById: actor.userId,
          tasks: {
            create: (g.tasks ?? [])
              .filter((t) => t?.title?.trim())
              .slice(0, 30)
              .map((t) => ({
                planId,
                title: t.title.trim().slice(0, 200),
                description: t.description?.trim().slice(0, 2000) || null,
                dueDate: parseDate(t.dueDate) ?? null,
                priority: oneOf(TASK_PRIORITIES, t.priority, "medium"),
                weight: Math.min(100, Math.max(1, Number(t.weight) || 1)),
                cost: Math.max(0, Number(t.cost) || 0),
                assigneeName: t.assigneeName || null,
                followerName: t.followerName || null,
                order: taskOrder++,
                createdById: actor.userId,
              })),
          },
        },
      })
    )
  );

  return { imported: goals.length };
}
