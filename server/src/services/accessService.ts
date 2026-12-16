import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/ApiError";

// ——————————————————————————————————————————————
// accessService — المصدر الوحيد لقرارات الوصول في الهيكل التنظيمي
// ——————————————————————————————————————————————
//
//  الأدوار على مستوى مساحة العمل (owner/admin/member/viewer) تحسم
//  «ماذا يستطيع أن يفعل»، والأقسام تحسم «أين يستطيع أن يفعله»:
//
//  • owner/admin  → كل شيء في كل الأقسام.
//  • member       → يرى أقسامه وخططها ومشاريعها، ويُنشئ مشاريع في أقسامه.
//  • viewer       → يرى ما يراه العضو، ولا يكتب شيئاً.
//
//  رئيس القسم (head) يُنشئ خطط قسمه ويديرها. قائد الخطة (lead) يدير
//  خطته، والمساهم (contributor) يعدّل أهدافها ومهامها.
//
//  المشاريع (ToolRun):
//   visibility = department → يراه كل أعضاء القسم وأعضاء الخطة.
//   visibility = restricted → المُنشئ + الأعضاء المختارون + المالك/المشرفون.
//   المشاريع القديمة بلا قسم ولا خطة تبقى مرئية لكل المساحة كما كانت.
// ——————————————————————————————————————————————

export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";
export type ProjectLevel = "view" | "edit" | "manage";

export interface Actor {
  userId: string;
  workspaceId: string;
  memberId: string;
  role: WorkspaceRole;
  isAdmin: boolean;
  canWrite: boolean;
  /** الأقسام التي ينتمي إليها */
  departmentIds: string[];
  /** الأقسام التي يرأسها */
  headOfDepartmentIds: string[];
  /** الخطط التي ينتمي إليها */
  planIds: string[];
  /** بيانات تعريف المستخدم لتسريع مطابقة «مهامي» دون استعلامات إضافية */
  userName?: string | null;
  userEmail?: string | null;
  memberEmail?: string | null;
}

/** يبني هوية الفاعل من عضويته الفعّالة وأقسامه — استعلام SQL واحد مجمّع */
export async function loadActor(
  workspaceId: string,
  userId: string,
  role: string
): Promise<Actor> {
  const r = (role as WorkspaceRole) || "viewer";
  const isAdmin = r === "owner" || r === "admin";

  if (typeof (prisma as any).$queryRawUnsafe === "function") {
    const rows = await prisma.$queryRawUnsafe<
      Array<{
        member_id: string;
        member_email: string | null;
        user_name: string | null;
        user_email: string | null;
        department_ids: string[] | null;
        head_department_ids: string[] | null;
        plan_ids: string[] | null;
      }>
    >(
      `SELECT
        wm.id AS member_id,
        wm.email AS member_email,
        u.name AS user_name,
        u.email AS user_email,
        COALESCE(
          (SELECT array_agg(dm.department_id) FROM department_members dm WHERE dm.workspace_member_id = wm.id),
          ARRAY[]::text[]
        ) AS department_ids,
        COALESCE(
          (SELECT array_agg(dm.department_id) FROM department_members dm WHERE dm.workspace_member_id = wm.id AND dm.role = 'head'),
          ARRAY[]::text[]
        ) AS head_department_ids,
        COALESCE(
          (SELECT array_agg(pm.plan_id) FROM plan_members pm WHERE pm.workspace_member_id = wm.id),
          ARRAY[]::text[]
        ) AS plan_ids
      FROM workspace_members wm
      LEFT JOIN users u ON u.id = wm.user_id
      WHERE wm.workspace_id = $1 AND wm.user_id = $2 AND wm.status = 'active'
      LIMIT 1`,
      workspaceId,
      userId
    );

    const row = rows[0];
    if (!row) {
      throw ApiError.accessDenied("ليس لديك عضوية فعّالة في مساحة العمل هذه.");
    }

    return {
      userId,
      workspaceId,
      memberId: row.member_id,
      role: r,
      isAdmin,
      canWrite: r !== "viewer",
      departmentIds: row.department_ids ?? [],
      headOfDepartmentIds: row.head_department_ids ?? [],
      planIds: row.plan_ids ?? [],
      userName: row.user_name,
      userEmail: row.user_email,
      memberEmail: row.member_email,
    };
  }

  const member = await prisma.workspaceMember.findFirst({
    where: { workspaceId, userId, status: "active" },
    select: {
      id: true,
      email: true,
      user: { select: { name: true, email: true } },
      departmentMemberships: { select: { departmentId: true, role: true } },
      planMemberships: { select: { planId: true } },
    },
  });

  if (!member) {
    throw ApiError.accessDenied("ليس لديك عضوية فعّالة في مساحة العمل هذه.");
  }

  return {
    userId,
    workspaceId,
    memberId: member.id,
    role: r,
    isAdmin,
    canWrite: r !== "viewer",
    departmentIds: member.departmentMemberships.map((d) => d.departmentId),
    headOfDepartmentIds: member.departmentMemberships
      .filter((d) => d.role === "head")
      .map((d) => d.departmentId),
    planIds: member.planMemberships.map((p) => p.planId),
    userName: member.user?.name ?? null,
    userEmail: member.user?.email ?? null,
    memberEmail: member.email,
  };
}

// ——————————————————————————————————————————————
// Departments
// ——————————————————————————————————————————————

export function departmentListWhere(actor: Actor): Prisma.DepartmentWhereInput {
  if (actor.isAdmin) return { workspaceId: actor.workspaceId };
  return { workspaceId: actor.workspaceId, id: { in: actor.departmentIds } };
}

export function canViewDepartment(actor: Actor, departmentId: string): boolean {
  return actor.isAdmin || actor.departmentIds.includes(departmentId);
}

export function assertCanManageDepartments(actor: Actor) {
  if (!actor.isAdmin) {
    throw ApiError.accessDenied("إدارة الأقسام متاحة للمالك والمشرفين فقط.");
  }
}

/** إنشاء خطة في قسم: المالك/المشرف أو رئيس القسم */
export function assertCanCreatePlanIn(actor: Actor, departmentId: string) {
  if (actor.isAdmin) return;
  if (actor.canWrite && actor.headOfDepartmentIds.includes(departmentId)) return;
  throw ApiError.accessDenied("إنشاء الخطط متاح للمالك والمشرفين ورؤساء الأقسام فقط.");
}

// ——————————————————————————————————————————————
// Task-level RBAC — المصدر الوحيد لصلاحيات المهام
// ——————————————————————————————————————————————

export interface TaskOwnershipFields {
  assigneeMemberId?: string | null;
  assigneeName?: string | null;
  assigneeEmail?: string | null;
  followerMemberId?: string | null;
  followerName?: string | null;
  followerEmail?: string | null;
}

/**
 * المعرّفات الموثوقة للفاعل (من الجلسة وقاعدة البيانات) لمطابقة حقول
 * المسؤول / المعني بالمتابعة في PlanTask وSwotTask.
 */
export function getActorIdentifiers(actor: Actor): string[] {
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
  add(actor.memberId, false);
  add(actor.userId, false);
  add(actor.userName, false);
  add(actor.userEmail, true);
  add(actor.memberEmail, true);
  return Array.from(set);
}

function matchesActorValue(identifiers: Set<string>, val?: string | null): boolean {
  const clean = val?.trim().toLowerCase();
  if (!clean) return false;
  return identifiers.has(clean);
}

/** هل الفاعل هو المسؤول عن تنفيذ المهمة؟ */
export function isTaskAssignee(actor: Actor, task: TaskOwnershipFields): boolean {
  if (task.assigneeMemberId) {
    return task.assigneeMemberId === actor.memberId;
  }
  const ids = new Set(getActorIdentifiers(actor));
  return (
    matchesActorValue(ids, task.assigneeName) ||
    matchesActorValue(ids, task.assigneeEmail)
  );
}

/** هل الفاعل هو المعني بمتابعة المهمة؟ */
export function isTaskFollower(actor: Actor, task: TaskOwnershipFields): boolean {
  if (task.followerMemberId) {
    return task.followerMemberId === actor.memberId;
  }
  const ids = new Set(getActorIdentifiers(actor));
  return (
    matchesActorValue(ids, task.followerName) ||
    matchesActorValue(ids, task.followerEmail)
  );
}

/** المالك والمدير يرون كل المهام؛ العضو والمُطّلع يرون فقط ما هم مسؤولون عنه أو معنيون بمتابعته */
export function canViewTask(actor: Actor, task: TaskOwnershipFields): boolean {
  if (actor.isAdmin) return true;
  return isTaskAssignee(actor, task) || isTaskFollower(actor, task);
}

/** إنشاء/حذف/تعديل كامل المهام والأهداف والخطط متاح للمالك والمدير فقط */
export function canManageTasks(actor: Actor): boolean {
  return actor.isAdmin;
}

/**
 * تحديث حالة ونسبة إنجاز المهمة:
 *  - المالك والمدير: مسموح دائماً.
 *  - العضو (member): فقط إذا كان هو المسؤول (assignee). المعني بالمتابعة يشاهد فقط.
 *  - المُطّلع (viewer): ممنوع.
 */
export function canUpdateTaskProgress(actor: Actor, task: TaskOwnershipFields): boolean {
  if (actor.isAdmin) return true;
  if (!actor.canWrite) return false;
  return isTaskAssignee(actor, task);
}

/** شرط Prisma لمهام العضو في PlanTask (مسؤول أو معني بالمتابعة) */
export function memberPlanTaskWhere(actor: Actor): Prisma.PlanTaskWhereInput {
  const identifiers = getActorIdentifiers(actor);
  const or: Prisma.PlanTaskWhereInput[] = [
    { assigneeMemberId: actor.memberId },
    { followerMemberId: actor.memberId },
  ];
  for (const ident of identifiers) {
    or.push(
      { assigneeMemberId: null, assigneeName: { equals: ident, mode: "insensitive" } },
      { followerMemberId: null, followerName: { equals: ident, mode: "insensitive" } }
    );
  }
  return { OR: or };
}

/** شرط Prisma لمهام العضو في SwotTask (مسؤول أو معني بالمتابعة) */
export function memberSwotTaskWhere(actor: Actor): Prisma.SwotTaskWhereInput {
  const identifiers = getActorIdentifiers(actor);
  const or: Prisma.SwotTaskWhereInput[] = [];
  for (const ident of identifiers) {
    or.push(
      { assignee: { equals: ident, mode: "insensitive" } },
      { follower: { equals: ident, mode: "insensitive" } }
    );
  }
  return or.length > 0 ? { OR: or } : { id: "__none__" };
}

// ——————————————————————————————————————————————
// Plans
// ——————————————————————————————————————————————

export function planListWhere(actor: Actor): Prisma.PlanWhereInput {
  if (actor.isAdmin) return { workspaceId: actor.workspaceId };
  return {
    workspaceId: actor.workspaceId,
    tasks: { some: memberPlanTaskWhere(actor) },
  };
}

export interface PlanAccess {
  canView: boolean;
  /** تعديل الأهداف والمهام */
  canEditContent: boolean;
  /** تعديل بيانات الخطة وفريقها وحذفها */
  canManage: boolean;
  /** دوره داخل الخطة إن كان عضواً فيها */
  planRole: string | null;
}

type PlanForAccess = {
  id: string;
  workspaceId: string;
  departmentId: string;
  members: { workspaceMemberId: string; role: string }[];
};

export function computePlanAccess(actor: Actor, plan: PlanForAccess): PlanAccess {
  const membership = plan.members.find((m) => m.workspaceMemberId === actor.memberId);
  const planRole = membership?.role ?? null;

  if (plan.workspaceId !== actor.workspaceId) {
    return { canView: false, canEditContent: false, canManage: false, planRole };
  }

  if (actor.isAdmin) {
    return { canView: true, canEditContent: true, canManage: true, planRole };
  }

  // العضو والمُطّلع لا يديران ولا يعدّلان محتوى الخطط — يريان فقط ما يرتبط بمهامهما
  const inDepartment = actor.departmentIds.includes(plan.departmentId);
  const canView = inDepartment || Boolean(membership);

  return { canView, canEditContent: false, canManage: false, planRole };
}

/** يجلب الخطة ويتحقق من صلاحية العرض — يرفع 404 لا 403 كي لا يكشف وجودها */
export async function getPlanWithAccess(actor: Actor, planId: string) {
  const plan = await prisma.plan.findFirst({
    where: { id: planId, workspaceId: actor.workspaceId },
    include: { members: { select: { workspaceMemberId: true, role: true } } },
  });

  if (!plan) throw ApiError.notFound("الخطة المطلوبة غير موجودة.");

  const access = computePlanAccess(actor, plan);
  if (actor.isAdmin) {
    return { plan, access };
  }

  // للعضو: يرى الخطة فقط إذا كانت مرتبطة بمهمة مسندة إليه أو معني بمتابعتها
  const hasVisibleTask = await prisma.planTask.findFirst({
    where: { planId: plan.id, ...memberPlanTaskWhere(actor) },
    select: { id: true },
  });
  if (!hasVisibleTask) {
    throw ApiError.notFound("الخطة المطلوبة غير موجودة.");
  }

  return { plan, access: { ...access, canView: true, canEditContent: false, canManage: false } };
}

// ——————————————————————————————————————————————
// Projects (ToolRun)
// ——————————————————————————————————————————————

export function projectListWhere(actor: Actor): Prisma.ToolRunWhereInput {
  if (actor.isAdmin) return { workspaceId: actor.workspaceId };

  return {
    workspaceId: actor.workspaceId,
    OR: [
      { userId: actor.userId },
      { permissions: { some: { workspaceMemberId: actor.memberId } } },
      { swotCustomGoals: { some: { tasks: { some: memberSwotTaskWhere(actor) } } } },
      { plan: { tasks: { some: memberPlanTaskWhere(actor) } } },
    ],
  };
}

type RunForAccess = {
  workspaceId: string;
  userId: string;
  departmentId: string | null;
  planId: string | null;
  visibility: string;
  permissions: { workspaceMemberId: string; level: string }[];
  plan?: { members: { workspaceMemberId: string }[] } | null;
};

const LEVEL_RANK: Record<ProjectLevel, number> = { view: 1, edit: 2, manage: 3 };

/** أعلى مستوى وصول للفاعل على المشروع — null يعني لا وصول */
export function computeProjectLevel(actor: Actor, run: RunForAccess): ProjectLevel | null {
  if (run.workspaceId !== actor.workspaceId) return null;
  if (actor.isAdmin) return "manage";
  if (run.userId === actor.userId) return actor.canWrite ? "manage" : "view";

  const explicit = run.permissions.find((p) => p.workspaceMemberId === actor.memberId);
  const level: ProjectLevel | null = explicit ? (explicit.level as ProjectLevel) : null;

  // المُطّلع لا يتجاوز العرض مهما مُنح
  if (level && !actor.canWrite) return "view";
  return level;
}

export function hasLevel(level: ProjectLevel | null, required: ProjectLevel): boolean {
  return Boolean(level) && LEVEL_RANK[level as ProjectLevel] >= LEVEL_RANK[required];
}

export const runAccessInclude = {
  permissions: { select: { workspaceMemberId: true, level: true } },
  plan: { select: { members: { select: { workspaceMemberId: true } } } },
} as const;

/** يجلب المشروع ويتحقق من المستوى المطلوب */
export async function getRunWithAccess(
  actor: Actor,
  runId: string,
  required: ProjectLevel = "view"
) {
  const run = await prisma.toolRun.findFirst({
    where: { id: runId, workspaceId: actor.workspaceId },
    include: runAccessInclude,
  });

  if (!run) throw ApiError.notFound("المشروع المطلوب غير موجود.");

  const level = computeProjectLevel(actor, run);
  if (!level) throw ApiError.notFound("المشروع المطلوب غير موجود.");

  if (!hasLevel(level, required)) {
    const messages: Record<ProjectLevel, string> = {
      view: "ليس لديك صلاحية عرض هذا المشروع.",
      edit: "صلاحيتك على هذا المشروع لا تسمح بالتعديل.",
      manage: "إدارة هذا المشروع وصلاحياته متاحة لمُنشئه ومن يملك صلاحية الإدارة.",
    };
    throw ApiError.accessDenied(messages[required]);
  }

  return { run, level };
}

/**
 * يحدّد القسم والخطة اللذين يُحفظ فيهما مشروع جديد.
 *
 *  • الخطة تفرض قسمها، ويجب أن يملك الفاعل حق تعديل محتواها أو أن يكون من القسم.
 *  • القسم الصريح يجب أن يكون من أقسام الفاعل (إلا المالك/المشرف).
 *  • العضو بلا قسم صريح: قسمه الوحيد تلقائياً، أو رفض بطلب الاختيار إن تعددت.
 */
export async function resolveProjectPlacement(
  actor: Actor,
  input: { departmentId?: string | null; planId?: string | null }
): Promise<{ departmentId: string | null; planId: string | null }> {
  if (input.planId) {
    const { plan, access } = await getPlanWithAccess(actor, input.planId);
    if (!actor.canWrite || !access.canView) {
      throw ApiError.accessDenied("لا يمكنك حفظ مشاريع في هذه الخطة.");
    }
    return { departmentId: plan.departmentId, planId: plan.id };
  }

  if (input.departmentId) {
    const department = await prisma.department.findFirst({
      where: { id: input.departmentId, workspaceId: actor.workspaceId },
      select: { id: true },
    });
    if (!department || !canViewDepartment(actor, department.id)) {
      throw ApiError.accessDenied("لا يمكنك الحفظ في هذا القسم.");
    }
    return { departmentId: department.id, planId: null };
  }

  if (actor.isAdmin) return { departmentId: null, planId: null };

  // إذا كان العضو في خطة واحدة فقط، يتم حفظ مشاريعه فيها تلقائياً.
  if (actor.planIds.length === 1) {
    const plan = await prisma.plan.findUnique({
      where: { id: actor.planIds[0] },
      select: { departmentId: true }
    });
    if (plan) {
      return { departmentId: plan.departmentId, planId: actor.planIds[0] };
    }
  }

  // إذا لم يكن في خطة محددة، نتحقق من الأقسام.
  if (actor.departmentIds.length === 1) {
    return { departmentId: actor.departmentIds[0], planId: null };
  }

  // إذا كان العضو في أكثر من خطة أو قسم، ولا توجد آلية في الواجهة لاختيار الوجهة بعد،
  // سنحفظه بدون قسم/خطة بشكل مؤقت حتى يطلب المستخدم تحديد وجهة.
  // أو يمكننا أن نختار أول خطة أو قسم بشكل افتراضي.
  // دعنا نحفظه عامّاً، أو نرفع خطأ يطلب تحديد الوجهة.
  if (actor.departmentIds.length > 1 || actor.planIds.length > 1) {
    // كحل مؤقت لحين دعم اختيار الوجهة من واجهة الأداة:
    // إذا كان في عدة خطط، نختار الأولى
    if (actor.planIds.length > 0) {
      const plan = await prisma.plan.findUnique({
        where: { id: actor.planIds[0] },
        select: { departmentId: true }
      });
      if (plan) return { departmentId: plan.departmentId, planId: actor.planIds[0] };
    }
    if (actor.departmentIds.length > 0) {
      return { departmentId: actor.departmentIds[0], planId: null };
    }
  }

  return { departmentId: null, planId: null };
}

