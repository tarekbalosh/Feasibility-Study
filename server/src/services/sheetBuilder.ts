import {
  type Actor,
  type PlanAccess,
  canUpdateTaskProgress,
  canViewTask,
} from "./accessService";

// ——————————————————————————————————————————————
// sheetBuilder — يحوّل أهداف الخطة ومهامها إلى صفوف جدول مسطّحة
// ——————————————————————————————————————————————
//  قواعد الرؤية (تُفرض هنا في الخادم، لا في الواجهة):
//   • مالك/مشرف المساحة، رئيس القسم، قائد الخطة (canManage) → كل الصفوف.
//   • غير ذلك → الوسائل التي هو «مسؤولها» أو «المعني بمتابعتها» فقط.
//  نسبة إنجاز الهدف ومجموع الموازنة تُحسبان من الصفوف المرئية فقط، فلا
//  يتسرّب رقم من صف مخفي.
// ——————————————————————————————————————————————

export type SheetStatus = "completed" | "overdue" | "in_progress" | "not_started";
export type SheetImportance = "normal" | "medium" | "high";
export type SheetSourceType = "tool" | "management" | "kpi" | "custom";
export type SheetReferenceType =
  | "kpi"
  | "management"
  | "custom"
  | "swot"
  | "pest"
  | "porter"
  | "feasibility-study"
  | "need"
  | null;

export interface SheetMember {
  id: string;
  name: string;
}

export interface SheetGoalInput {
  id: string;
  title: string;
  weight: number;
  order: number;
  status: string;
  department?: { id: string; name: string } | null;
  sourceType?: string | null;
  toolSlug?: string | null;
  referenceType: string | null;
  referenceDetail: string | null;
  sourceRun: { id: string; title: string; toolSlug: string } | null;
}

export interface SheetTaskInput {
  id: string;
  goalId: string | null;
  title: string;
  assigneeMemberId: string | null;
  assigneeName: string | null;
  followerMemberId: string | null;
  followerName: string | null;
  assignee: SheetMember | null;
  follower: SheetMember | null;
  dueDate: Date | null;
  priority: string;
  status: string;
  progress: number;
  weight: number | null;
  cost: number | null;
  need: string | null;
  party: string | null;
  order: number;
}

export interface SheetPlanInput {
  id: string;
  name: string;
  status: string;
  department: { id: string; name: string };
}

export interface SheetRow {
  /** معرّف ثابت للصف: المهمة، أو الهدف إن لم تكن له وسائل */
  rowId: string;
  planId: string;
  planName: string;
  taskId: string | null;
  goalId: string | null;
  /** أول صف في مجموعة الهدف — تُدمج عنده الخلايا (rowSpan) */
  isGroupStart: boolean;
  groupSize: number;
  groupIndex: number;
  departmentId: string;
  departmentName: string;
  sourceType: SheetSourceType;
  toolSlug: string | null;
  /** قيمة موحّدة للتصفية: معرّف الأداة (مثل swot/pest/porter) أو management أو kpi */
  source: string;
  referenceType: SheetReferenceType;
  referenceDetail: string | null;
  sourceRun: { id: string; title: string; toolSlug: string } | null;
  goalTitle: string | null;
  goalProgress: number;
  meansTitle: string | null;
  weight: number | null;
  assignee: SheetMember | null;
  assigneeName: string | null;
  follower: SheetMember | null;
  followerName: string | null;
  importance: SheetImportance | null;
  status: SheetStatus | null;
  progress: number | null;
  need: string | null;
  party: string | null;
  dueDate: string | null;
  budget: number | null;
  /** تعديل كل الحقول */
  canEdit: boolean;
  /** تعديل الحالة والإنجاز فقط (المسؤول عن المهمة) */
  canEditProgress: boolean;
}

export interface SheetSummary {
  totalGoals: number;
  totalTasks: number;
  overdueTasks: number;
  avgProgress: number;
  totalBudget: number;
}

export interface SheetResult {
  plan: { id: string; name: string; status: string; department: { id: string; name: string } };
  rows: SheetRow[];
  totals: { budget: number; rows: number; goals: number };
  summary: SheetSummary;
  scope: "all" | "assigned";
  access: PlanAccess;
}

export function computeSheetSummary(rows: SheetRow[]): SheetSummary {
  const seenGoals = new Set<string>();
  const goalProgressList: number[] = [];
  let totalTasks = 0;
  let overdueTasks = 0;
  let totalBudget = 0;

  for (const r of rows) {
    if (r.goalId) {
      const gk = `${r.planId}:${r.goalId}`;
      if (!seenGoals.has(gk)) {
        seenGoals.add(gk);
        goalProgressList.push(Number(r.goalProgress || 0));
      }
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

  return {
    totalGoals: seenGoals.size,
    totalTasks,
    overdueTasks,
    avgProgress,
    totalBudget,
  };
}

const REFERENCE_TYPES = [
  "kpi",
  "management",
  "custom",
  "swot",
  "pest",
  "porter",
  "feasibility-study",
  "need",
] as const;

export function mapStatus(task: { status: string; dueDate: Date | null }, now: number): SheetStatus {
  if (task.status === "done") return "completed";
  if (task.dueDate && task.dueDate.getTime() < now) return "overdue";
  if (task.status === "in_progress" || task.status === "review") return "in_progress";
  return "not_started";
}

export function mapImportance(priority: string): SheetImportance {
  if (priority === "high" || priority === "urgent") return "high";
  if (priority === "medium") return "medium";
  return "normal";
}

export function resolveGoalSourceMeta(goal: SheetGoalInput | null): {
  sourceType: SheetSourceType;
  toolSlug: string | null;
  source: string;
  referenceType: SheetReferenceType;
} {
  if (!goal) {
    return {
      sourceType: "tool",
      toolSlug: "swot",
      source: "swot",
      referenceType: null,
    };
  }

  const rawSourceType = goal.sourceType?.trim().toLowerCase();
  const rawRefType = goal.referenceType?.trim().toLowerCase();
  const rawToolSlug = (goal.toolSlug || goal.sourceRun?.toolSlug || "").trim().toLowerCase();

  if (rawSourceType === "custom" || rawRefType === "custom") {
    return {
      sourceType: "custom",
      toolSlug: null,
      source: "custom",
      referenceType: "custom",
    };
  }

  if (rawSourceType === "management" || rawRefType === "management" || rawRefType === "need") {
    return {
      sourceType: "management",
      toolSlug: null,
      source: "management",
      referenceType: rawRefType === "need" ? "need" : "management",
    };
  }

  if (rawSourceType === "kpi" || rawRefType === "kpi") {
    return {
      sourceType: "kpi",
      toolSlug: null,
      source: "kpi",
      referenceType: "kpi",
    };
  }

  const resolvedSlug =
    rawToolSlug ||
    (rawRefType && ["swot", "pest", "porter", "feasibility-study"].includes(rawRefType)
      ? rawRefType
      : "swot");

  const refType: SheetReferenceType = (REFERENCE_TYPES as readonly string[]).includes(
    rawRefType ?? ""
  )
    ? (rawRefType as SheetReferenceType)
    : (REFERENCE_TYPES as readonly string[]).includes(resolvedSlug)
      ? (resolvedSlug as SheetReferenceType)
      : "swot";

  return {
    sourceType: "tool",
    toolSlug: resolvedSlug,
    source: resolvedSlug,
    referenceType: refType,
  };
}

function taskProgress(t: { status: string; progress: number }) {
  return t.status === "done" ? 100 : Math.min(100, Math.max(0, t.progress));
}

/** إنجاز موزون على الوسائل المرئية فقط؛ وعند غياب الأوزان يُحسب بمتوسط بسيط */
export function weightedOf(tasks: { weight: number | null; status: string; progress: number }[]): number {
  if (tasks.length === 0) return 0;
  let total = 0;
  let done = 0;
  for (const t of tasks) {
    if (t.weight !== null && t.weight > 0) {
      total += t.weight;
      done += t.weight * taskProgress(t);
    }
  }
  if (total === 0) {
    const simpleSum = tasks.reduce((s, t) => s + taskProgress(t), 0);
    return Math.round(simpleSum / tasks.length);
  }
  return Math.round(done / total);
}

export function isTaskVisible(actor: Actor, access: PlanAccess, task: SheetTaskInput): boolean {
  if (actor.isAdmin || access.canManage) return true;
  return canViewTask(actor, {
    assigneeMemberId: task.assigneeMemberId,
    assigneeName: task.assigneeName || task.assignee?.name || null,
    followerMemberId: task.followerMemberId,
    followerName: task.followerName || task.follower?.name || null,
  });
}

export function buildSheet(params: {
  actor: Actor;
  access: PlanAccess;
  plan: SheetPlanInput;
  goals: SheetGoalInput[];
  tasks: SheetTaskInput[];
  now?: number;
}): SheetResult {
  const { actor, access, plan, goals, tasks } = params;
  const now = params.now ?? Date.now();
  const seesAll = access.canManage;

  // طبقة دفاع ثانية: حتى لو مرّر المستدعي صفوفاً زائدة تُسقَط هنا
  const visibleTasks = tasks.filter((t) => isTaskVisible(actor, access, t));

  const byGoal = new Map<string, SheetTaskInput[]>();
  const orphans: SheetTaskInput[] = [];
  for (const t of visibleTasks) {
    if (t.goalId && goals.some((g) => g.id === t.goalId)) {
      const list = byGoal.get(t.goalId) ?? [];
      list.push(t);
      byGoal.set(t.goalId, list);
    } else {
      orphans.push(t);
    }
  }

  const sortTasks = (a: SheetTaskInput, b: SheetTaskInput) => a.order - b.order;
  const rows: SheetRow[] = [];
  let groupIndex = 0;

  const toRow = (
    t: SheetTaskInput,
    goal: SheetGoalInput | null,
    meta: { start: boolean; size: number; idx: number; goalProgress: number }
  ): SheetRow => {
    const canProgress =
      access.canEditContent ||
      canUpdateTaskProgress(actor, {
        assigneeMemberId: t.assigneeMemberId,
        assigneeName: t.assigneeName || t.assignee?.name || null,
      });
    const srcMeta = resolveGoalSourceMeta(goal);
    const effectiveDept = goal?.department ?? plan.department;
    const defaultDetail =
      srcMeta.sourceType === "management"
        ? effectiveDept.name && effectiveDept.name !== "—"
          ? effectiveDept.name
          : "الإدارة"
        : srcMeta.sourceType === "kpi"
          ? goal?.title ?? "KPI"
          : srcMeta.sourceType === "custom"
            ? goal?.referenceDetail ?? null
            : goal?.sourceRun?.title ?? null;

    return {
      rowId: t.id,
      planId: plan.id,
      planName: plan.name,
      taskId: t.id,
      goalId: goal?.id ?? null,
      isGroupStart: meta.start,
      groupSize: meta.size,
      groupIndex: meta.idx,
      departmentId: effectiveDept.id,
      departmentName: effectiveDept.name,
      sourceType: srcMeta.sourceType,
      toolSlug: srcMeta.toolSlug,
      source: srcMeta.source,
      referenceType: goal ? srcMeta.referenceType : null,
      referenceDetail: goal?.referenceDetail || defaultDetail,
      sourceRun: goal?.sourceRun ?? null,
      goalTitle: goal?.title ?? null,
      goalProgress: meta.goalProgress,
      meansTitle: t.title,
      weight: t.weight ?? null,
      assignee: t.assignee,
      assigneeName: t.assigneeName || t.assignee?.name || null,
      follower: t.follower,
      followerName: t.followerName || t.follower?.name || null,
      importance: mapImportance(t.priority),
      status: mapStatus(t, now),
      progress: taskProgress(t),
      need: t.need,
      party: t.party,
      dueDate: t.dueDate ? t.dueDate.toISOString() : null,
      budget: t.cost ?? null,
      canEdit: access.canEditContent,
      canEditProgress: canProgress,
    };
  };

  const ordered = [...goals].sort((a, b) => a.order - b.order);
  for (const goal of ordered) {
    const list = (byGoal.get(goal.id) ?? []).sort(sortTasks);

    if (list.length === 0) {
      // هدف بلا وسائل مرئية: يظهر لمن يرى الكل فقط، فلا يكشف الموظفُ أهدافاً لا تخصه
      if (!seesAll) continue;
      const srcMeta = resolveGoalSourceMeta(goal);
      const effectiveDept = goal.department ?? plan.department;
      const defaultDetail =
        srcMeta.sourceType === "management"
          ? effectiveDept.name && effectiveDept.name !== "—"
            ? effectiveDept.name
            : "الإدارة"
          : srcMeta.sourceType === "kpi"
            ? goal.title
            : srcMeta.sourceType === "custom"
              ? goal.referenceDetail ?? null
              : goal.sourceRun?.title ?? null;

      rows.push({
        rowId: `goal:${goal.id}`,
        planId: plan.id,
        planName: plan.name,
        taskId: null,
        goalId: goal.id,
        isGroupStart: true,
        groupSize: 1,
        groupIndex: groupIndex++,
        departmentId: effectiveDept.id,
        departmentName: effectiveDept.name,
        sourceType: srcMeta.sourceType,
        toolSlug: srcMeta.toolSlug,
        source: srcMeta.source,
        referenceType: srcMeta.referenceType,
        referenceDetail: goal.referenceDetail || defaultDetail,
        sourceRun: goal.sourceRun,
        goalTitle: goal.title,
        goalProgress: goal.status === "completed" ? 100 : 0,
        meansTitle: null,
        weight: null,
        assignee: null,
        assigneeName: null,
        follower: null,
        followerName: null,
        importance: null,
        status: null,
        progress: null,
        need: null,
        party: null,
        dueDate: null,
        budget: null,
        canEdit: access.canEditContent,
        canEditProgress: false,
      });
      continue;
    }

    const goalProgress = weightedOf(list);
    const idx = groupIndex++;
    list.forEach((t, i) =>
      rows.push(toRow(t, goal, { start: i === 0, size: list.length, idx, goalProgress }))
    );
  }

  // وسائل بلا هدف: كل منها مجموعة مستقلة
  for (const t of orphans.sort(sortTasks)) {
    rows.push(
      toRow(t, null, {
        start: true,
        size: 1,
        idx: groupIndex++,
        goalProgress: taskProgress(t),
      })
    );
  }

  const summary = computeSheetSummary(rows);

  return {
    plan,
    rows,
    totals: {
      budget: summary.totalBudget,
      rows: rows.length,
      goals: summary.totalGoals,
    },
    summary,
    scope: seesAll ? "all" : "assigned",
    access,
  };
}
