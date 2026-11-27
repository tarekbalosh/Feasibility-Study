import { prisma } from "../config/prisma";
import type { Actor } from "./accessService";
import type {
  GoalQueryFilters,
  TaskQueryFilters,
  UnifiedGoalItem,
  UnifiedGoalTaskPreview,
  UnifiedPlanOption,
  UnifiedTaskItem,
} from "./goalsTasksService";

// ——————————————————————————————————————————————
// Fast SQL-First Queries for /api/tasks & /api/goals
// ——————————————————————————————————————————————

export interface TaskCountsResult {
  all: number;
  mine: number;
  overdue: number;
  completed: number;
  inProgress: number;
  notStarted: number;
}

export interface TaskFilterMetaResult {
  plans: UnifiedPlanOption[];
  goals: Array<{
    id: string;
    goalNumber: number;
    title: string;
    planId: string;
    planName: string;
    planSourceType: "plan" | "tool";
    source: string;
    sourceType: "tool" | "management" | "kpi" | "custom";
    referenceDetail: string | null;
    canEdit: boolean;
    tasksCount: number;
    currentWeightSum: number;
  }>;
}

async function resolveActorIdentifiers(actor: Actor): Promise<string[]> {
  const set = new Set<string>();
  const add = (val?: string | null, isEmail = false) => {
    const clean = val?.trim().toLowerCase();
    if (!clean) return;
    set.add(clean);
    if (isEmail && clean.includes("@")) {
      const local = clean.split("@")[0];
      if (local) set.add(local);
    }
  };

  if (actor.userName !== undefined || actor.userEmail !== undefined || actor.memberEmail !== undefined) {
    add(actor.userName, false);
    add(actor.userEmail, true);
    add(actor.memberEmail, true);
    return Array.from(set);
  }

  // Fallback if Actor was constructed without loadActor
  const rows = await prisma.$queryRawUnsafe<
    Array<{ user_name: string | null; user_email: string | null; member_email: string | null }>
  >(
    `SELECT u.name AS user_name, u.email AS user_email, wm.email AS member_email
     FROM workspace_members wm
     LEFT JOIN users u ON u.id = wm.user_id
     WHERE wm.id = $1
     LIMIT 1`,
    actor.memberId
  );
  if (rows[0]) {
    add(rows[0].user_name, false);
    add(rows[0].user_email, true);
    add(rows[0].member_email, true);
  }
  return Array.from(set);
}

function buildBaseParams(actor: Actor, actorIdentifiers: string[]): unknown[] {
  return [
    actor.workspaceId,
    actor.memberId,
    actor.userId,
    actor.isAdmin,
    actor.canWrite,
    actor.departmentIds,
    actor.headOfDepartmentIds,
    actorIdentifiers,
  ];
}

const UNIFIED_TASKS_CTE = `
WITH unified_tasks AS (
  SELECT
    pt.id,
    pt.title,
    pt.description,
    pt.goal_id AS goal_id,
    CASE WHEN pt.goal_id IS NULL THEN NULL ELSE COALESCE(pg.title, 'هدف محذوف') END AS goal_title,
    CASE
      WHEN LOWER(COALESCE(pg.source_type, '')) = 'custom' OR LOWER(COALESCE(pg.reference_type, '')) = 'custom' THEN 'custom'
      WHEN LOWER(COALESCE(pg.source_type, '')) = 'management' OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need') THEN 'management'
      WHEN LOWER(COALESCE(pg.source_type, '')) = 'kpi' OR LOWER(COALESCE(pg.reference_type, '')) = 'kpi' THEN 'kpi'
      ELSE 'tool'
    END AS goal_source_type,
    CASE
      WHEN LOWER(COALESCE(pg.source_type, '')) IN ('management', 'kpi', 'custom') OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need', 'kpi', 'custom') THEN NULL
      ELSE LOWER(COALESCE(NULLIF(pg.tool_slug, ''), NULLIF(sr.tool_slug, ''), NULLIF(pg.reference_type, ''), 'swot'))
    END AS goal_tool_slug,
    CASE
      WHEN LOWER(COALESCE(pg.source_type, '')) = 'custom' OR LOWER(COALESCE(pg.reference_type, '')) = 'custom' THEN 'custom'
      WHEN LOWER(COALESCE(pg.source_type, '')) = 'management' OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need') THEN 'management'
      WHEN LOWER(COALESCE(pg.source_type, '')) = 'kpi' OR LOWER(COALESCE(pg.reference_type, '')) = 'kpi' THEN 'kpi'
      ELSE LOWER(COALESCE(NULLIF(pg.tool_slug, ''), NULLIF(sr.tool_slug, ''), NULLIF(pg.reference_type, ''), 'swot'))
    END AS goal_source,
    pg.reference_type AS goal_reference_type,
    COALESCE(pg.reference_detail, gd.name, d.name, sr.title) AS goal_reference_detail,
    p.id AS plan_id,
    p.name AS plan_name,
    'plan'::text AS plan_source_type,
    (pt.goal_id IS NULL) AS is_standalone,
    COALESCE(pg.department_id, p.department_id) AS department_id,
    COALESCE(gd.name, d.name) AS department_name,
    pt.assignee_member_id,
    NULLIF(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, '')), '') AS assignee_name,
    pt.follower_member_id,
    NULLIF(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, '')), '') AS follower_name,
    CASE
      WHEN LOWER(COALESCE(pt.priority, '')) IN ('high', 'urgent') THEN 'high'
      WHEN LOWER(COALESCE(pt.priority, '')) = 'medium' THEN 'medium'
      ELSE 'normal'
    END AS importance,
    CASE
      WHEN LOWER(COALESCE(pt.status, '')) IN ('done', 'completed') OR COALESCE(pt.progress, 0) >= 100 THEN 'completed'
      WHEN LOWER(COALESCE(pt.status, '')) = 'overdue' THEN 'overdue'
      WHEN pt.due_date IS NOT NULL AND pt.due_date < CURRENT_DATE THEN 'overdue'
      WHEN LOWER(COALESCE(pt.status, '')) IN ('in_progress', 'review') OR COALESCE(pt.progress, 0) > 0 THEN 'in_progress'
      ELSE 'not_started'
    END AS computed_status,
    CASE WHEN LOWER(COALESCE(pt.status, '')) = 'done' THEN 100 ELSE COALESCE(pt.progress, 0) END AS computed_progress,
    pt.due_date,
    pt.weight,
    pt.cost,
    'SAR'::text AS currency,
    pt.created_at,
    (
      $5::boolean AND (
        $4::boolean
        OR p.department_id = ANY($7::text[])
        OR pm.role IN ('lead', 'contributor')
      )
    ) AS can_edit,
    (
      pt.assignee_member_id = $2
      OR pt.follower_member_id = $2
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, ''))) = ANY($8::text[])
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, ''))) = ANY($8::text[])
    ) AS is_mine
  FROM plan_tasks pt
  INNER JOIN plans p ON p.id = pt.plan_id
  LEFT JOIN plan_goals pg ON pg.id = pt.goal_id
  LEFT JOIN tool_runs sr ON sr.id = pg.source_run_id
  LEFT JOIN departments gd ON gd.id = pg.department_id
  LEFT JOIN departments d ON d.id = p.department_id
  LEFT JOIN plan_members pm ON pm.plan_id = p.id AND pm.workspace_member_id = $2
  LEFT JOIN workspace_members awm ON awm.id = pt.assignee_member_id
  LEFT JOIN users au ON au.id = awm.user_id
  LEFT JOIN workspace_members fwm ON fwm.id = pt.follower_member_id
  LEFT JOIN users fu ON fu.id = fwm.user_id
  WHERE p.workspace_id = $1
    AND (
      $4::boolean
      OR p.department_id = ANY($6::text[])
      OR pm.workspace_member_id IS NOT NULL
    )
    AND (
      $4::boolean
      OR p.department_id = ANY($7::text[])
      OR pm.role = 'lead'
      OR pt.assignee_member_id = $2
      OR pt.follower_member_id = $2
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, ''))) = ANY($8::text[])
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, ''))) = ANY($8::text[])
    )

  UNION ALL

  SELECT
    st.id,
    st.title,
    NULL::text AS description,
    scg.id AS goal_id,
    COALESCE(NULLIF(TRIM(scg.goal_text), ''), 'هدف محذوف') AS goal_title,
    CASE
      WHEN LOWER(COALESCE(scg.source_type, '')) = 'custom' THEN 'custom'
      WHEN LOWER(COALESCE(scg.source_type, '')) = 'management' THEN 'management'
      WHEN LOWER(COALESCE(scg.source_type, '')) = 'kpi' THEN 'kpi'
      ELSE 'tool'
    END AS goal_source_type,
    CASE
      WHEN LOWER(COALESCE(scg.source_type, '')) IN ('management', 'kpi', 'custom') THEN NULL
      ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
    END AS goal_tool_slug,
    CASE
      WHEN LOWER(COALESCE(scg.source_type, '')) = 'custom' THEN 'custom'
      WHEN LOWER(COALESCE(scg.source_type, '')) = 'management' THEN 'management'
      WHEN LOWER(COALESCE(scg.source_type, '')) = 'kpi' THEN 'kpi'
      ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
    END AS goal_source,
    CASE
      WHEN LOWER(COALESCE(scg.source_type, '')) IN ('management', 'kpi', 'custom') THEN LOWER(scg.source_type)
      ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
    END AS goal_reference_type,
    COALESCE(scg.reference_detail, gd.name, tr.title) AS goal_reference_detail,
    tr.id AS plan_id,
    tr.title AS plan_name,
    'tool'::text AS plan_source_type,
    FALSE AS is_standalone,
    COALESCE(scg.department_id, tr.department_id) AS department_id,
    COALESCE(gd.name, d.name) AS department_name,
    NULL::text AS assignee_member_id,
    NULLIF(TRIM(COALESCE(st.assignee, '')), '') AS assignee_name,
    NULL::text AS follower_member_id,
    NULLIF(TRIM(COALESCE(st.follower, '')), '') AS follower_name,
    CASE
      WHEN LOWER(COALESCE(st.priority, '')) IN ('high', 'urgent') THEN 'high'
      WHEN LOWER(COALESCE(st.priority, '')) = 'medium' THEN 'medium'
      ELSE 'normal'
    END AS importance,
    CASE
      WHEN LOWER(COALESCE(st.status, '')) IN ('done', 'completed') OR COALESCE(st.progress, 0) >= 100 THEN 'completed'
      WHEN LOWER(COALESCE(st.status, '')) = 'overdue' THEN 'overdue'
      WHEN st.due_date IS NOT NULL AND st.due_date < CURRENT_DATE THEN 'overdue'
      WHEN LOWER(COALESCE(st.status, '')) IN ('in_progress', 'review') OR COALESCE(st.progress, 0) > 0 THEN 'in_progress'
      ELSE 'not_started'
    END AS computed_status,
    CASE WHEN LOWER(COALESCE(st.status, '')) = 'completed' THEN 100 ELSE COALESCE(st.progress, 0) END AS computed_progress,
    st.due_date,
    st.weight,
    st.cost,
    COALESCE(st.currency, 'SAR') AS currency,
    st.created_at,
    ($4::boolean OR tr.user_id = $3 OR $5::boolean) AS can_edit,
    (
      LOWER(TRIM(COALESCE(st.assignee, ''))) = ANY($8::text[])
      OR LOWER(TRIM(COALESCE(st.follower, ''))) = ANY($8::text[])
    ) AS is_mine
  FROM swot_tasks st
  INNER JOIN swot_custom_goals scg ON scg.id = st.goal_id
  INNER JOIN tool_runs tr ON tr.id = scg.swot_analysis_id
  LEFT JOIN departments gd ON gd.id = scg.department_id
  LEFT JOIN departments d ON d.id = tr.department_id
  WHERE tr.workspace_id = $1
    AND (tr.plan_id IS NULL OR NOT EXISTS (SELECT 1 FROM plans p2 WHERE p2.id = tr.plan_id AND p2.workspace_id = $1))
    AND (
      $4::boolean
      OR tr.user_id = $3
      OR (tr.visibility = 'department' AND (tr.department_id IS NULL OR tr.department_id = ANY($6::text[])))
      OR EXISTS (SELECT 1 FROM project_permissions pp WHERE pp.tool_run_id = tr.id AND pp.workspace_member_id = $2)
    )

  UNION ALL

  -- المهام المستقلة: بلا هدف وبلا خطة (LEFT JOIN للأعضاء لعدم إخفاء أي مهمة)
  SELECT
    pt.id,
    pt.title,
    pt.description,
    NULL::text AS goal_id,
    NULL::text AS goal_title,
    'standalone'::text AS goal_source_type,
    NULL::text AS goal_tool_slug,
    'standalone'::text AS goal_source,
    NULL::text AS goal_reference_type,
    NULL::text AS goal_reference_detail,
    NULL::text AS plan_id,
    NULL::text AS plan_name,
    NULL::text AS plan_source_type,
    TRUE AS is_standalone,
    NULL::text AS department_id,
    NULL::text AS department_name,
    pt.assignee_member_id,
    NULLIF(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, '')), '') AS assignee_name,
    pt.follower_member_id,
    NULLIF(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, '')), '') AS follower_name,
    CASE
      WHEN LOWER(COALESCE(pt.priority, '')) IN ('high', 'urgent') THEN 'high'
      WHEN LOWER(COALESCE(pt.priority, '')) = 'medium' THEN 'medium'
      ELSE 'normal'
    END AS importance,
    CASE
      WHEN LOWER(COALESCE(pt.status, '')) IN ('done', 'completed') OR COALESCE(pt.progress, 0) >= 100 THEN 'completed'
      WHEN LOWER(COALESCE(pt.status, '')) = 'overdue' THEN 'overdue'
      WHEN pt.due_date IS NOT NULL AND pt.due_date < CURRENT_DATE THEN 'overdue'
      WHEN LOWER(COALESCE(pt.status, '')) IN ('in_progress', 'review') OR COALESCE(pt.progress, 0) > 0 THEN 'in_progress'
      ELSE 'not_started'
    END AS computed_status,
    CASE WHEN LOWER(COALESCE(pt.status, '')) = 'done' THEN 100 ELSE COALESCE(pt.progress, 0) END AS computed_progress,
    pt.due_date,
    NULL::int AS weight,
    pt.cost,
    'SAR'::text AS currency,
    pt.created_at,
    ($4::boolean OR ($5::boolean AND pt.created_by_id = $3)) AS can_edit,
    (
      pt.assignee_member_id = $2
      OR pt.follower_member_id = $2
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, ''))) = ANY($8::text[])
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, ''))) = ANY($8::text[])
    ) AS is_mine
  FROM plan_tasks pt
  LEFT JOIN workspace_members awm ON awm.id = pt.assignee_member_id
  LEFT JOIN users au ON au.id = awm.user_id
  LEFT JOIN workspace_members fwm ON fwm.id = pt.follower_member_id
  LEFT JOIN users fu ON fu.id = fwm.user_id
  WHERE pt.plan_id IS NULL
    AND pt.goal_id IS NULL
    AND pt.workspace_id = $1
    AND (
      $4::boolean
      OR pt.created_by_id = $3
      OR pt.assignee_member_id = $2
      OR pt.follower_member_id = $2
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, ''))) = ANY($8::text[])
      OR LOWER(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, ''))) = ANY($8::text[])
    )
)
`;

/** 1) استعلام تجميعي واحد لأعداد التبويبات: كل المهام / مهامي / المتأخرة */
export async function queryTaskCountsSql(actor: Actor): Promise<{ counts: TaskCountsResult; dbMs: number }> {
  const t0 = performance.now();
  const actorIdentifiers = await resolveActorIdentifiers(actor);
  const params = buildBaseParams(actor, actorIdentifiers);

  const rows = await prisma.$queryRawUnsafe<
    Array<{
      all_count: number;
      mine_count: number;
      overdue_count: number;
      completed_count: number;
      in_progress_count: number;
      not_started_count: number;
    }>
  >(
    `${UNIFIED_TASKS_CTE}
    SELECT
      COUNT(*)::int AS all_count,
      COUNT(*) FILTER (WHERE is_mine)::int AS mine_count,
      COUNT(*) FILTER (WHERE computed_status = 'overdue')::int AS overdue_count,
      COUNT(*) FILTER (WHERE computed_status = 'completed')::int AS completed_count,
      COUNT(*) FILTER (WHERE computed_status = 'in_progress')::int AS in_progress_count,
      COUNT(*) FILTER (WHERE computed_status = 'not_started')::int AS not_started_count
    FROM unified_tasks`,
    ...params
  );

  const r = rows[0];
  return {
    counts: {
      all: Number(r?.all_count ?? 0),
      mine: Number(r?.mine_count ?? 0),
      overdue: Number(r?.overdue_count ?? 0),
      completed: Number(r?.completed_count ?? 0),
      inProgress: Number(r?.in_progress_count ?? 0),
      notStarted: Number(r?.not_started_count ?? 0),
    },
    dbMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}

/** 2) استعلام واحد مرقّم ومفلتر في SQL لقائمة المهام */
export async function queryTasksPageSql(
  actor: Actor,
  filters: TaskQueryFilters = {}
): Promise<{
  tasks: UnifiedTaskItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  dbMs: number;
}> {
  const t0 = performance.now();
  const actorIdentifiers = await resolveActorIdentifiers(actor);
  const params = buildBaseParams(actor, actorIdentifiers);
  const whereClauses: string[] = [];

  const pushParam = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.tab === "mine") {
    whereClauses.push("is_mine = TRUE");
  } else if (filters.tab === "overdue") {
    whereClauses.push("computed_status = 'overdue'");
  }

  if (filters.planId?.trim()) {
    whereClauses.push(`plan_id = ${pushParam(filters.planId.trim())}`);
  }
  if (filters.goalId?.trim()) {
    whereClauses.push(`goal_id = ${pushParam(filters.goalId.trim())}`);
  }
  if (filters.linkType === "standalone") {
    whereClauses.push("is_standalone = TRUE");
  } else if (filters.linkType === "goal") {
    whereClauses.push("is_standalone = FALSE");
  }
  if (filters.departmentId?.trim()) {
    whereClauses.push(`department_id = ${pushParam(filters.departmentId.trim())}`);
  }
  if (filters.status?.trim()) {
    whereClauses.push(`computed_status = ${pushParam(filters.status.trim().toLowerCase())}`);
  }
  if (filters.importance?.trim()) {
    whereClauses.push(`importance = ${pushParam(filters.importance.trim().toLowerCase())}`);
  }
  if (filters.assignee?.trim()) {
    const aRef = pushParam(filters.assignee.trim());
    const aLower = pushParam(filters.assignee.trim().toLowerCase());
    whereClauses.push(`(assignee_member_id = ${aRef} OR LOWER(COALESCE(assignee_name, '')) = ${aLower})`);
  }

  const src = (filters.source || filters.tool || "").trim().toLowerCase();
  if (src) {
    if (src === "custom") {
      whereClauses.push(`(goal_source_type = 'custom' OR goal_source = 'custom')`);
    } else if (src.startsWith("custom:")) {
      const targetLabel = src.slice("custom:".length).trim().replace(/\s+/g, " ");
      const lblRef = pushParam(targetLabel);
      whereClauses.push(
        `(goal_source_type = 'custom' AND LOWER(regexp_replace(TRIM(COALESCE(goal_reference_detail, '')), '\\s+', ' ', 'g')) = ${lblRef})`
      );
    } else if (src === "management" || src === "kpi") {
      const sRef = pushParam(src);
      whereClauses.push(`(goal_source_type = ${sRef} OR goal_source = ${sRef})`);
    } else {
      const sRef = pushParam(src);
      whereClauses.push(`(goal_source = ${sRef} OR goal_tool_slug = ${sRef})`);
    }
  }

  if (filters.start) {
    const startRef = pushParam(`${filters.start}T00:00:00.000Z`);
    whereClauses.push(`(due_date IS NOT NULL AND due_date >= ${startRef}::timestamptz)`);
  }
  if (filters.end) {
    const endRef = pushParam(`${filters.end}T23:59:59.999Z`);
    whereClauses.push(`(due_date IS NOT NULL AND due_date <= ${endRef}::timestamptz)`);
  }

  if (filters.q?.trim()) {
    const likeRef = pushParam(`%${filters.q.trim()}%`);
    whereClauses.push(
      `(title ILIKE ${likeRef} OR COALESCE(goal_title, '') ILIKE ${likeRef} OR COALESCE(plan_name, '') ILIKE ${likeRef} OR (is_standalone AND 'مستقلة' ILIKE ${likeRef}) OR COALESCE(assignee_name, '') ILIKE ${likeRef} OR COALESCE(follower_name, '') ILIKE ${likeRef} OR COALESCE(department_name, '') ILIKE ${likeRef})`
    );
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const sortOrder = filters.sortOrder === "asc" ? "ASC" : "DESC";
  let orderSql = `created_at ${sortOrder}, id ASC`;
  if (filters.sortBy === "dueDate") {
    orderSql = `due_date ${sortOrder} NULLS LAST, created_at DESC`;
  } else if (filters.sortBy === "progress") {
    orderSql = `computed_progress ${sortOrder}, created_at DESC`;
  } else if (filters.sortBy === "cost") {
    orderSql = `COALESCE(cost, 0) ${sortOrder}, created_at DESC`;
  } else if (filters.sortBy === "weight") {
    orderSql = `COALESCE(weight, 0) ${sortOrder}, created_at DESC`;
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 30));
  const offset = (page - 1) * limit;
  const limitRef = pushParam(limit);
  const offsetRef = pushParam(offset);

  const rows = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      title: string;
      description: string | null;
      goal_id: string | null;
      goal_title: string | null;
      goal_source_type: "tool" | "management" | "kpi" | "custom" | "standalone";
      goal_tool_slug: string | null;
      goal_source: string;
      goal_reference_type: string | null;
      goal_reference_detail: string | null;
      plan_id: string | null;
      plan_name: string | null;
      plan_source_type: "plan" | "tool" | null;
      is_standalone: boolean;
      department_id: string | null;
      department_name: string | null;
      assignee_member_id: string | null;
      assignee_name: string | null;
      follower_member_id: string | null;
      follower_name: string | null;
      importance: "normal" | "medium" | "high";
      computed_status: "not_started" | "in_progress" | "overdue" | "completed";
      computed_progress: number;
      due_date: Date | null;
      weight: number | null;
      cost: number | null;
      currency: string | null;
      created_at: Date;
      can_edit: boolean;
      is_mine: boolean;
      total_count: number;
    }>
  >(
    `${UNIFIED_TASKS_CTE}
    SELECT
      id, title, description, goal_id, goal_title, goal_source_type, goal_tool_slug,
      goal_source, goal_reference_type, goal_reference_detail,
      plan_id, plan_name, plan_source_type, is_standalone, department_id, department_name,
      assignee_member_id, assignee_name, follower_member_id, follower_name,
      importance, computed_status, computed_progress, due_date, weight, cost, currency,
      created_at, can_edit, is_mine,
      COUNT(*) OVER()::int AS total_count
    FROM unified_tasks
    ${whereSql}
    ORDER BY ${orderSql}
    LIMIT ${limitRef} OFFSET ${offsetRef}`,
    ...params
  );

  const total = rows.length > 0 ? Number(rows[0].total_count ?? 0) : 0;

  const tasks: UnifiedTaskItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    goalId: r.goal_id,
    goalTitle: r.goal_title,
    goalSourceType: r.goal_source_type,
    goalToolSlug: r.goal_tool_slug,
    goalSource: r.goal_source,
    goalReferenceType: r.goal_reference_type || r.goal_source,
    goalReferenceDetail: r.goal_reference_detail,
    planId: r.plan_id,
    planName: r.plan_name,
    planSourceType: r.plan_source_type,
    isStandalone: Boolean(r.is_standalone),
    departmentId: r.department_id,
    departmentName: r.department_name,
    assigneeMemberId: r.assignee_member_id,
    assigneeName: r.assignee_name,
    followerMemberId: r.follower_member_id,
    followerName: r.follower_name,
    importance: r.importance,
    status: r.computed_status,
    progress: Number(r.computed_progress ?? 0),
    dueDate: r.due_date ? new Date(r.due_date).toISOString() : null,
    weight: r.weight !== null && r.weight !== undefined ? Number(r.weight) : null,
    cost: r.cost !== null && r.cost !== undefined ? Number(r.cost) : null,
    currency: r.currency || "SAR",
    createdAt: new Date(r.created_at).toISOString(),
    canEdit: Boolean(r.can_edit),
    canEditProgress: Boolean(r.can_edit || (actor.canWrite && r.is_mine)),
    canDelete: Boolean(r.can_edit),
    isMine: Boolean(r.is_mine),
  }));

  return {
    tasks,
    total,
    page,
    limit,
    hasMore: offset + tasks.length < total,
    dbMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}

/** 3) استعلام خفيف موازٍ للقوائم المساعدة (الخطط والأهداف) — يُحمَّل كسولاً ويُخزّن مؤقتاً */
export async function queryTaskFilterMetaSql(
  actor: Actor
): Promise<{ meta: TaskFilterMetaResult; dbMs: number }> {
  const t0 = performance.now();
  const baseParams = [
    actor.workspaceId,
    actor.memberId,
    actor.userId,
    actor.isAdmin,
    actor.canWrite,
    actor.departmentIds,
    actor.headOfDepartmentIds,
  ];

  const [planRows, goalRows] = await Promise.all([
    prisma.$queryRawUnsafe<
      Array<{
        id: string;
        name: string;
        source_type: "plan" | "tool";
        tool_slug: string | null;
        department_id: string | null;
        department_name: string | null;
        can_edit: boolean;
        start_date: Date | null;
        end_date: Date | null;
      }>
    >(
      `SELECT
        p.id,
        p.name,
        'plan'::text AS source_type,
        NULL::text AS tool_slug,
        p.department_id,
        d.name AS department_name,
        ($5::boolean AND ($4::boolean OR p.department_id = ANY($7::text[]) OR pm.role IN ('lead', 'contributor'))) AS can_edit,
        p.start_date,
        p.end_date
      FROM plans p
      LEFT JOIN departments d ON d.id = p.department_id
      LEFT JOIN plan_members pm ON pm.plan_id = p.id AND pm.workspace_member_id = $2
      WHERE p.workspace_id = $1
        AND ($4::boolean OR p.department_id = ANY($6::text[]) OR pm.workspace_member_id IS NOT NULL)

      UNION ALL

      SELECT
        tr.id,
        tr.title AS name,
        'tool'::text AS source_type,
        tr.tool_slug,
        tr.department_id,
        d.name AS department_name,
        ($4::boolean OR tr.user_id = $3 OR $5::boolean) AS can_edit,
        tr.created_at AS start_date,
        NULL::timestamptz AS end_date
      FROM tool_runs tr
      LEFT JOIN departments d ON d.id = tr.department_id
      WHERE tr.workspace_id = $1
        AND (tr.plan_id IS NULL OR NOT EXISTS (SELECT 1 FROM plans p2 WHERE p2.id = tr.plan_id AND p2.workspace_id = $1))
        AND (
          $4::boolean
          OR tr.user_id = $3
          OR (tr.visibility = 'department' AND (tr.department_id IS NULL OR tr.department_id = ANY($6::text[])))
          OR EXISTS (SELECT 1 FROM project_permissions pp WHERE pp.tool_run_id = tr.id AND pp.workspace_member_id = $2)
        )
      ORDER BY start_date DESC NULLS LAST`,
      ...baseParams
    ),

    prisma.$queryRawUnsafe<
      Array<{
        id: string;
        title: string;
        plan_id: string;
        plan_name: string;
        plan_source_type: "plan" | "tool";
        source_type: "tool" | "management" | "kpi" | "custom";
        source: string;
        reference_detail: string | null;
        can_edit: boolean;
        tasks_count: number;
        weight_sum: number;
      }>
    >(
      `SELECT
        pg.id,
        pg.title,
        p.id AS plan_id,
        p.name AS plan_name,
        'plan'::text AS plan_source_type,
        CASE
          WHEN LOWER(COALESCE(pg.source_type, '')) = 'custom' OR LOWER(COALESCE(pg.reference_type, '')) = 'custom' THEN 'custom'
          WHEN LOWER(COALESCE(pg.source_type, '')) = 'management' OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need') THEN 'management'
          WHEN LOWER(COALESCE(pg.source_type, '')) = 'kpi' OR LOWER(COALESCE(pg.reference_type, '')) = 'kpi' THEN 'kpi'
          ELSE 'tool'
        END AS source_type,
        CASE
          WHEN LOWER(COALESCE(pg.source_type, '')) = 'custom' OR LOWER(COALESCE(pg.reference_type, '')) = 'custom' THEN 'custom'
          WHEN LOWER(COALESCE(pg.source_type, '')) = 'management' OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need') THEN 'management'
          WHEN LOWER(COALESCE(pg.source_type, '')) = 'kpi' OR LOWER(COALESCE(pg.reference_type, '')) = 'kpi' THEN 'kpi'
          ELSE LOWER(COALESCE(NULLIF(pg.tool_slug, ''), NULLIF(pg.reference_type, ''), 'swot'))
        END AS source,
        pg.reference_detail,
        ($5::boolean AND ($4::boolean OR p.department_id = ANY($7::text[]) OR pm.role IN ('lead', 'contributor'))) AS can_edit,
        COUNT(pt.id)::int AS tasks_count,
        COALESCE(SUM(COALESCE(pt.weight, 0)), 0)::int AS weight_sum
      FROM plan_goals pg
      INNER JOIN plans p ON p.id = pg.plan_id
      LEFT JOIN plan_members pm ON pm.plan_id = p.id AND pm.workspace_member_id = $2
      LEFT JOIN plan_tasks pt ON pt.goal_id = pg.id
      WHERE p.workspace_id = $1
        AND ($4::boolean OR p.department_id = ANY($6::text[]) OR pm.workspace_member_id IS NOT NULL)
      GROUP BY pg.id, p.id, pm.role

      UNION ALL

      SELECT
        scg.id,
        TRIM(scg.goal_text) AS title,
        tr.id AS plan_id,
        tr.title AS plan_name,
        'tool'::text AS plan_source_type,
        CASE
          WHEN LOWER(COALESCE(scg.source_type, '')) = 'custom' THEN 'custom'
          WHEN LOWER(COALESCE(scg.source_type, '')) = 'management' THEN 'management'
          WHEN LOWER(COALESCE(scg.source_type, '')) = 'kpi' THEN 'kpi'
          ELSE 'tool'
        END AS source_type,
        CASE
          WHEN LOWER(COALESCE(scg.source_type, '')) = 'custom' THEN 'custom'
          WHEN LOWER(COALESCE(scg.source_type, '')) = 'management' THEN 'management'
          WHEN LOWER(COALESCE(scg.source_type, '')) = 'kpi' THEN 'kpi'
          ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
        END AS source,
        COALESCE(scg.reference_detail, tr.title) AS reference_detail,
        ($4::boolean OR tr.user_id = $3 OR $5::boolean) AS can_edit,
        COUNT(st.id)::int AS tasks_count,
        COALESCE(SUM(COALESCE(st.weight, 0)), 0)::int AS weight_sum
      FROM swot_custom_goals scg
      INNER JOIN tool_runs tr ON tr.id = scg.swot_analysis_id
      LEFT JOIN swot_tasks st ON st.goal_id = scg.id
      WHERE tr.workspace_id = $1
        AND TRIM(COALESCE(scg.goal_text, '')) <> ''
        AND (tr.plan_id IS NULL OR NOT EXISTS (SELECT 1 FROM plans p2 WHERE p2.id = tr.plan_id AND p2.workspace_id = $1))
        AND (
          $4::boolean
          OR tr.user_id = $3
          OR (tr.visibility = 'department' AND (tr.department_id IS NULL OR tr.department_id = ANY($6::text[])))
          OR EXISTS (SELECT 1 FROM project_permissions pp WHERE pp.tool_run_id = tr.id AND pp.workspace_member_id = $2)
        )
      GROUP BY scg.id, tr.id`,
      ...baseParams
    ),
  ]);

  const plans: UnifiedPlanOption[] = planRows.map((p) => ({
    id: p.id,
    name: p.name,
    sourceType: p.source_type,
    toolSlug: p.tool_slug,
    departmentId: p.department_id,
    departmentName: p.department_name,
    canEditContent: Boolean(p.can_edit),
    startDate: p.start_date ? new Date(p.start_date).toISOString() : null,
    endDate: p.end_date ? new Date(p.end_date).toISOString() : null,
  }));

  const goals = goalRows.map((g, idx) => ({
    id: g.id,
    goalNumber: idx + 1,
    title: g.title,
    planId: g.plan_id,
    planName: g.plan_name,
    planSourceType: g.plan_source_type,
    source: g.source,
    sourceType: g.source_type,
    referenceDetail: g.reference_detail,
    canEdit: Boolean(g.can_edit),
    tasksCount: Number(g.tasks_count ?? 0),
    currentWeightSum: Number(g.weight_sum ?? 0),
  }));

  return {
    meta: { plans, goals },
    dbMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}

/** 4) استعلام SQL مجمّع وسريع لصفحة «إدارة الأهداف» مع الترقيم والفلترة من الخادم */
export async function queryGoalsPageSql(
  actor: Actor,
  filters: GoalQueryFilters = {}
): Promise<{
  goals: UnifiedGoalItem[];
  allCount: number;
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  hasDepartments: boolean;
  summary: {
    totalGoals: number;
    completedGoals: number;
    inProgressGoals: number;
    notStartedGoals: number;
    avgProgress: number;
  };
  dbMs: number;
}> {
  const t0 = performance.now();
  const actorIdentifiers = await resolveActorIdentifiers(actor);
  const params = buildBaseParams(actor, actorIdentifiers);

  const pushParam = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  const whereClauses: string[] = [];
  if (filters.planId?.trim()) {
    whereClauses.push(`plan_id = ${pushParam(filters.planId.trim())}`);
  }
  if (filters.departmentId?.trim()) {
    whereClauses.push(`department_id = ${pushParam(filters.departmentId.trim())}`);
  }
  if (filters.status?.trim()) {
    whereClauses.push(`computed_status = ${pushParam(filters.status.trim().toLowerCase())}`);
  }

  const src = (filters.source || filters.tool || "").trim().toLowerCase();
  if (src) {
    if (src === "custom") {
      whereClauses.push(`(source_type = 'custom' OR source = 'custom')`);
    } else if (src.startsWith("custom:")) {
      const targetLabel = src.slice("custom:".length).trim().replace(/\s+/g, " ");
      const lblRef = pushParam(targetLabel);
      whereClauses.push(
        `(source_type = 'custom' AND LOWER(regexp_replace(TRIM(COALESCE(reference_detail, '')), '\\s+', ' ', 'g')) = ${lblRef})`
      );
    } else if (src === "management" || src === "kpi") {
      const sRef = pushParam(src);
      whereClauses.push(`(source_type = ${sRef} OR source = ${sRef})`);
    } else {
      const sRef = pushParam(src);
      whereClauses.push(`(source = ${sRef} OR tool_slug = ${sRef})`);
    }
  }

  if (filters.start) {
    const startRef = pushParam(`${filters.start}T00:00:00.000Z`);
    whereClauses.push(`COALESCE(due_date, created_at) >= ${startRef}::timestamptz`);
  }
  if (filters.end) {
    const endRef = pushParam(`${filters.end}T23:59:59.999Z`);
    whereClauses.push(`COALESCE(due_date, created_at) <= ${endRef}::timestamptz`);
  }

  if (filters.q?.trim()) {
    const likeRef = pushParam(`%${filters.q.trim()}%`);
    whereClauses.push(
      `(title ILIKE ${likeRef} OR COALESCE(description, '') ILIKE ${likeRef} OR plan_name ILIKE ${likeRef} OR COALESCE(department_name, '') ILIKE ${likeRef} OR COALESCE(reference_detail, '') ILIKE ${likeRef})`
    );
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const sortOrder = filters.sortOrder === "desc" ? "DESC" : "ASC";
  let orderSql = `goal_number ${sortOrder}`;
  if (filters.sortBy === "createdAt") orderSql = `created_at ${sortOrder}`;
  else if (filters.sortBy === "progress") orderSql = `computed_progress ${sortOrder}`;
  else if (filters.sortBy === "tasksCount") orderSql = `tasks_count ${sortOrder}`;
  else if (filters.sortBy === "title") orderSql = `title ${sortOrder}`;

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(filters.limit) || 30));
  const offset = (page - 1) * limit;
  const limitRef = pushParam(limit);
  const offsetRef = pushParam(offset);

  const GOALS_CTE = `
  WITH raw_goals AS (
    SELECT
      pg.id,
      pg.title,
      pg.description,
      CASE
        WHEN LOWER(COALESCE(pg.source_type, '')) = 'custom' OR LOWER(COALESCE(pg.reference_type, '')) = 'custom' THEN 'custom'
        WHEN LOWER(COALESCE(pg.source_type, '')) = 'management' OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need') THEN 'management'
        WHEN LOWER(COALESCE(pg.source_type, '')) = 'kpi' OR LOWER(COALESCE(pg.reference_type, '')) = 'kpi' THEN 'kpi'
        ELSE 'tool'
      END AS source_type,
      CASE
        WHEN LOWER(COALESCE(pg.source_type, '')) IN ('management', 'kpi', 'custom') OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need', 'kpi', 'custom') THEN NULL
        ELSE LOWER(COALESCE(NULLIF(pg.tool_slug, ''), NULLIF(sr.tool_slug, ''), NULLIF(pg.reference_type, ''), 'swot'))
      END AS tool_slug,
      CASE
        WHEN LOWER(COALESCE(pg.source_type, '')) = 'custom' OR LOWER(COALESCE(pg.reference_type, '')) = 'custom' THEN 'custom'
        WHEN LOWER(COALESCE(pg.source_type, '')) = 'management' OR LOWER(COALESCE(pg.reference_type, '')) IN ('management', 'need') THEN 'management'
        WHEN LOWER(COALESCE(pg.source_type, '')) = 'kpi' OR LOWER(COALESCE(pg.reference_type, '')) = 'kpi' THEN 'kpi'
        ELSE LOWER(COALESCE(NULLIF(pg.tool_slug, ''), NULLIF(sr.tool_slug, ''), NULLIF(pg.reference_type, ''), 'swot'))
      END AS source,
      pg.reference_type,
      COALESCE(pg.reference_detail, gd.name, d.name, sr.title) AS reference_detail,
      sr.id AS source_run_id,
      sr.title AS source_run_title,
      sr.tool_slug AS source_run_tool_slug,
      p.id AS plan_id,
      p.name AS plan_name,
      'plan'::text AS plan_source_type,
      COALESCE(pg.department_id, p.department_id) AS department_id,
      COALESCE(gd.name, d.name) AS department_name,
      COALESCE(pg.start_date, p.start_date) AS start_date,
      COALESCE(pg.due_date, p.end_date) AS due_date,
      pg.created_at,
      pg.status AS raw_status,
      ($5::boolean AND ($4::boolean OR p.department_id = ANY($7::text[]) OR pm.role IN ('lead', 'contributor'))) AS can_edit,
      COUNT(pt.id)::int AS tasks_count,
      COUNT(pt.id) FILTER (WHERE LOWER(COALESCE(pt.status, '')) IN ('done', 'completed') OR COALESCE(pt.progress, 0) >= 100)::int AS tasks_done,
      CASE
        WHEN COUNT(pt.id) = 0 THEN
          CASE WHEN LOWER(COALESCE(pg.status, '')) = 'completed' THEN 100 WHEN LOWER(COALESCE(pg.status, '')) = 'in_progress' THEN 50 ELSE 0 END
        WHEN COALESCE(SUM(CASE WHEN COALESCE(pt.weight, 0) > 0 THEN pt.weight ELSE 0 END), 0) > 0 THEN
          ROUND(
            SUM(CASE WHEN COALESCE(pt.weight, 0) > 0 THEN pt.weight * (CASE WHEN LOWER(COALESCE(pt.status, '')) = 'done' THEN 100 ELSE COALESCE(pt.progress, 0) END) ELSE 0 END)::numeric
            / NULLIF(SUM(CASE WHEN COALESCE(pt.weight, 0) > 0 THEN pt.weight ELSE 0 END), 0)
          )::int
        ELSE
          ROUND(AVG(CASE WHEN LOWER(COALESCE(pt.status, '')) = 'done' THEN 100 ELSE COALESCE(pt.progress, 0) END))::int
      END AS computed_progress,
      COALESCE(
        json_agg(
          json_build_object(
            'id', pt.id,
            'title', pt.title,
            'assigneeName', NULLIF(TRIM(COALESCE(NULLIF(TRIM(au.name), ''), NULLIF(TRIM(pt.assignee_name), ''), awm.email, '')), ''),
            'assigneeMemberId', pt.assignee_member_id,
            'followerName', NULLIF(TRIM(COALESCE(NULLIF(TRIM(fu.name), ''), NULLIF(TRIM(pt.follower_name), ''), fwm.email, '')), ''),
            'followerMemberId', pt.follower_member_id,
            'importance', CASE WHEN LOWER(COALESCE(pt.priority, '')) IN ('high', 'urgent') THEN 'high' WHEN LOWER(COALESCE(pt.priority, '')) = 'medium' THEN 'medium' ELSE 'normal' END,
            'status', CASE
              WHEN LOWER(COALESCE(pt.status, '')) IN ('done', 'completed') OR COALESCE(pt.progress, 0) >= 100 THEN 'completed'
              WHEN pt.due_date IS NOT NULL AND pt.due_date < CURRENT_DATE THEN 'overdue'
              WHEN LOWER(COALESCE(pt.status, '')) IN ('in_progress', 'review') OR COALESCE(pt.progress, 0) > 0 THEN 'in_progress'
              ELSE 'not_started'
            END,
            'progress', CASE WHEN LOWER(COALESCE(pt.status, '')) = 'done' THEN 100 ELSE COALESCE(pt.progress, 0) END,
            'dueDate', pt.due_date,
            'weight', pt.weight,
            'cost', pt.cost,
            'currency', 'SAR'
          ) ORDER BY pt."order" ASC, pt.created_at ASC
        ) FILTER (WHERE pt.id IS NOT NULL),
        '[]'::json
      ) AS tasks_json
    FROM plan_goals pg
    INNER JOIN plans p ON p.id = pg.plan_id
    LEFT JOIN tool_runs sr ON sr.id = pg.source_run_id
    LEFT JOIN departments gd ON gd.id = pg.department_id
    LEFT JOIN departments d ON d.id = p.department_id
    LEFT JOIN plan_members pm ON pm.plan_id = p.id AND pm.workspace_member_id = $2
    LEFT JOIN plan_tasks pt ON pt.goal_id = pg.id
    LEFT JOIN workspace_members awm ON awm.id = pt.assignee_member_id
    LEFT JOIN users au ON au.id = awm.user_id
    LEFT JOIN workspace_members fwm ON fwm.id = pt.follower_member_id
    LEFT JOIN users fu ON fu.id = fwm.user_id
    WHERE p.workspace_id = $1
      AND ($4::boolean OR p.department_id = ANY($6::text[]) OR pm.workspace_member_id IS NOT NULL)
    GROUP BY pg.id, p.id, sr.id, gd.id, d.id, pm.role

    UNION ALL

    SELECT
      scg.id,
      TRIM(scg.goal_text) AS title,
      NULL::text AS description,
      CASE
        WHEN LOWER(COALESCE(scg.source_type, '')) = 'custom' THEN 'custom'
        WHEN LOWER(COALESCE(scg.source_type, '')) = 'management' THEN 'management'
        WHEN LOWER(COALESCE(scg.source_type, '')) = 'kpi' THEN 'kpi'
        ELSE 'tool'
      END AS source_type,
      CASE
        WHEN LOWER(COALESCE(scg.source_type, '')) IN ('management', 'kpi', 'custom') THEN NULL
        ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
      END AS tool_slug,
      CASE
        WHEN LOWER(COALESCE(scg.source_type, '')) = 'custom' THEN 'custom'
        WHEN LOWER(COALESCE(scg.source_type, '')) = 'management' THEN 'management'
        WHEN LOWER(COALESCE(scg.source_type, '')) = 'kpi' THEN 'kpi'
        ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
      END AS source,
      CASE
        WHEN LOWER(COALESCE(scg.source_type, '')) IN ('management', 'kpi', 'custom') THEN LOWER(scg.source_type)
        ELSE LOWER(COALESCE(NULLIF(scg.tool_slug, ''), NULLIF(tr.tool_slug, ''), 'swot'))
      END AS reference_type,
      COALESCE(scg.reference_detail, gd.name, tr.title) AS reference_detail,
      CASE WHEN LOWER(COALESCE(scg.source_type, 'tool')) = 'tool' THEN tr.id ELSE NULL END AS source_run_id,
      CASE WHEN LOWER(COALESCE(scg.source_type, 'tool')) = 'tool' THEN tr.title ELSE NULL END AS source_run_title,
      CASE WHEN LOWER(COALESCE(scg.source_type, 'tool')) = 'tool' THEN tr.tool_slug ELSE NULL END AS source_run_tool_slug,
      tr.id AS plan_id,
      tr.title AS plan_name,
      'tool'::text AS plan_source_type,
      COALESCE(scg.department_id, tr.department_id) AS department_id,
      COALESCE(gd.name, d.name) AS department_name,
      tr.created_at AS start_date,
      NULL::timestamptz AS due_date,
      scg.created_at,
      'not_started'::text AS raw_status,
      ($4::boolean OR tr.user_id = $3 OR $5::boolean) AS can_edit,
      COUNT(st.id)::int AS tasks_count,
      COUNT(st.id) FILTER (WHERE LOWER(COALESCE(st.status, '')) IN ('done', 'completed') OR COALESCE(st.progress, 0) >= 100)::int AS tasks_done,
      CASE
        WHEN COUNT(st.id) = 0 THEN 0
        WHEN COALESCE(SUM(CASE WHEN COALESCE(st.weight, 0) > 0 THEN st.weight ELSE 0 END), 0) > 0 THEN
          ROUND(
            SUM(CASE WHEN COALESCE(st.weight, 0) > 0 THEN st.weight * (CASE WHEN LOWER(COALESCE(st.status, '')) = 'completed' THEN 100 ELSE COALESCE(st.progress, 0) END) ELSE 0 END)::numeric
            / NULLIF(SUM(CASE WHEN COALESCE(st.weight, 0) > 0 THEN st.weight ELSE 0 END), 0)
          )::int
        ELSE
          ROUND(AVG(CASE WHEN LOWER(COALESCE(st.status, '')) = 'completed' THEN 100 ELSE COALESCE(st.progress, 0) END))::int
      END AS computed_progress,
      COALESCE(
        json_agg(
          json_build_object(
            'id', st.id,
            'title', st.title,
            'assigneeName', NULLIF(TRIM(COALESCE(st.assignee, '')), ''),
            'assigneeMemberId', NULL,
            'followerName', NULLIF(TRIM(COALESCE(st.follower, '')), ''),
            'followerMemberId', NULL,
            'importance', CASE WHEN LOWER(COALESCE(st.priority, '')) IN ('high', 'urgent') THEN 'high' WHEN LOWER(COALESCE(st.priority, '')) = 'medium' THEN 'medium' ELSE 'normal' END,
            'status', CASE
              WHEN LOWER(COALESCE(st.status, '')) IN ('done', 'completed') OR COALESCE(st.progress, 0) >= 100 THEN 'completed'
              WHEN st.due_date IS NOT NULL AND st.due_date < CURRENT_DATE THEN 'overdue'
              WHEN LOWER(COALESCE(st.status, '')) IN ('in_progress', 'review') OR COALESCE(st.progress, 0) > 0 THEN 'in_progress'
              ELSE 'not_started'
            END,
            'progress', CASE WHEN LOWER(COALESCE(st.status, '')) = 'completed' THEN 100 ELSE COALESCE(st.progress, 0) END,
            'dueDate', st.due_date,
            'weight', st.weight,
            'cost', st.cost,
            'currency', COALESCE(st.currency, 'SAR')
          ) ORDER BY st.task_index ASC, st.created_at ASC
        ) FILTER (WHERE st.id IS NOT NULL),
        '[]'::json
      ) AS tasks_json
    FROM swot_custom_goals scg
    INNER JOIN tool_runs tr ON tr.id = scg.swot_analysis_id
    LEFT JOIN departments gd ON gd.id = scg.department_id
    LEFT JOIN departments d ON d.id = tr.department_id
    LEFT JOIN swot_tasks st ON st.goal_id = scg.id
    WHERE tr.workspace_id = $1
      AND TRIM(COALESCE(scg.goal_text, '')) <> ''
      AND (tr.plan_id IS NULL OR NOT EXISTS (SELECT 1 FROM plans p2 WHERE p2.id = tr.plan_id AND p2.workspace_id = $1))
      AND (
        $4::boolean
        OR tr.user_id = $3
        OR (tr.visibility = 'department' AND (tr.department_id IS NULL OR tr.department_id = ANY($6::text[])))
        OR EXISTS (SELECT 1 FROM project_permissions pp WHERE pp.tool_run_id = tr.id AND pp.workspace_member_id = $2)
      )
    GROUP BY scg.id, tr.id, gd.id, d.id
  ),
  numbered_goals AS (
    SELECT
      *,
      ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC)::int AS goal_number,
      CASE
        WHEN tasks_count > 0 AND (tasks_done = tasks_count OR computed_progress >= 100) THEN 'completed'
        WHEN tasks_count > 0 AND computed_progress > 0 THEN 'in_progress'
        WHEN tasks_count = 0 AND LOWER(COALESCE(raw_status, '')) = 'completed' THEN 'completed'
        WHEN tasks_count = 0 AND LOWER(COALESCE(raw_status, '')) = 'in_progress' THEN 'in_progress'
        ELSE 'not_started'
      END AS computed_status
    FROM raw_goals
  ),
  summary_agg AS (
    SELECT
      COUNT(*)::int AS all_count,
      COUNT(*) FILTER (WHERE computed_status = 'completed')::int AS completed_goals,
      COUNT(*) FILTER (WHERE computed_status = 'in_progress')::int AS in_progress_goals,
      COUNT(*) FILTER (WHERE computed_status = 'not_started')::int AS not_started_goals,
      COALESCE(ROUND(AVG(computed_progress))::int, 0) AS avg_progress,
      BOOL_OR(department_name IS NOT NULL) AS has_departments
    FROM numbered_goals
  )
  SELECT
    ng.*,
    COUNT(*) OVER()::int AS filtered_total,
    sa.all_count,
    sa.completed_goals,
    sa.in_progress_goals,
    sa.not_started_goals,
    sa.avg_progress,
    sa.has_departments
  FROM numbered_goals ng
  CROSS JOIN summary_agg sa
  ${whereSql}
  ORDER BY ${orderSql}
  LIMIT ${limitRef} OFFSET ${offsetRef}
  `;

  const rows = await prisma.$queryRawUnsafe<Array<any>>(GOALS_CTE, ...params);

  // إذا كانت النتائج بعد الفلترة فارغة، نقرأ الملخص فقط باستعلام خفيف (أو نرجع أصفار)
  const first = rows[0];
  const filteredTotal = first ? Number(first.filtered_total ?? 0) : 0;

  const goals: UnifiedGoalItem[] = rows.map((r) => ({
    id: r.id,
    goalNumber: Number(r.goal_number),
    title: r.title,
    description: r.description ?? null,
    sourceType: r.source_type,
    toolSlug: r.tool_slug,
    source: r.source,
    referenceType: r.reference_type || r.source,
    referenceDetail: r.reference_detail,
    sourceRun: r.source_run_id
      ? { id: r.source_run_id, title: r.source_run_title, toolSlug: r.source_run_tool_slug }
      : null,
    planId: r.plan_id,
    planName: r.plan_name,
    planSourceType: r.plan_source_type,
    departmentId: r.department_id,
    departmentName: r.department_name,
    tasksCount: Number(r.tasks_count ?? 0),
    tasksDone: Number(r.tasks_done ?? 0),
    progress: Number(r.computed_progress ?? 0),
    status: r.computed_status,
    startDate: r.start_date ? new Date(r.start_date).toISOString() : null,
    dueDate: r.due_date ? new Date(r.due_date).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
    canEdit: Boolean(r.can_edit),
    canDelete: Boolean(r.can_edit),
    tasks: Array.isArray(r.tasks_json) ? (r.tasks_json as UnifiedGoalTaskPreview[]) : [],
  }));

  return {
    goals,
    allCount: first ? Number(first.all_count ?? 0) : 0,
    total: filteredTotal,
    page,
    limit,
    hasMore: offset + goals.length < filteredTotal,
    hasDepartments: Boolean(first?.has_departments),
    summary: {
      totalGoals: first ? Number(first.all_count ?? 0) : 0,
      completedGoals: first ? Number(first.completed_goals ?? 0) : 0,
      inProgressGoals: first ? Number(first.in_progress_goals ?? 0) : 0,
      notStartedGoals: first ? Number(first.not_started_goals ?? 0) : 0,
      avgProgress: first ? Number(first.avg_progress ?? 0) : 0,
    },
    dbMs: Math.round((performance.now() - t0) * 10) / 10,
  };
}
