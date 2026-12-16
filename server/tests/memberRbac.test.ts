import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from "vitest";
import http from "http";
import type { AddressInfo } from "net";

// ——————————————————————————————————————————————
// اختبارات شاملة لصلاحيات المدير مقابل العضو عبر مسارات Express API الفعلية
// تستخدم قاعدة بيانات وهمية في الذاكرة (لا تلمس قاعدة الإنتاج إطلاقاً)
// ——————————————————————————————————————————————

const WS_ID = "11111111-1111-4111-8111-111111111111";
const DEPT_ID = "22222222-2222-4222-8222-222222222222";
const PLAN_A_ID = "33333333-3333-4333-8333-333333333331";
const PLAN_B_ID = "33333333-3333-4333-8333-333333333332";
const GOAL_A_ID = "44444444-4444-4444-8444-444444444441";
const GOAL_B_ID = "44444444-4444-4444-8444-444444444442";
const RUN_ID = "55555555-5555-4555-8555-555555555555";
const SWOT_GOAL_A = "66666666-6666-4666-8666-666666666661";
const SWOT_GOAL_B = "66666666-6666-4666-8666-666666666662";

const ADMIN_USER_ID = "aaaa1111-1111-4111-8111-111111111111";
const MEMBER_USER_ID = "bbbb2222-2222-4222-8222-222222222222";
const OTHER_USER_ID = "cccc3333-3333-4333-8333-333333333333";

const ADMIN_MEMBER_ID = "m-admin-1";
const MEMBER_MEMBER_ID = "m-member-1";
const OTHER_MEMBER_ID = "m-other-1";

const PT_MINE_ASSIGNEE = "77777777-7777-4777-8777-777777777771";
const PT_MINE_FOLLOWER = "77777777-7777-4777-8777-777777777772";
const PT_OTHER_TASK = "77777777-7777-4777-8777-777777777773";
const ST_MINE_ASSIGNEE = "88888888-8888-4888-8888-888888888881";
const ST_MINE_FOLLOWER = "88888888-8888-4888-8888-888888888882";
const ST_OTHER_TASK = "88888888-8888-4888-8888-888888888883";

const store = vi.hoisted(() => ({
  users: [] as any[],
  members: [] as any[],
  departments: [] as any[],
  plans: [] as any[],
  planGoals: [] as any[],
  planTasks: [] as any[],
  toolRuns: [] as any[],
  swotGoals: [] as any[],
  swotTasks: [] as any[],
}));

function resetStore() {
  const now = new Date();
  const future = new Date(now.getTime() + 10 * 86400_000);
  store.users = [
    { id: ADMIN_USER_ID, name: "المدير العام", email: "admin@co.test" },
    { id: MEMBER_USER_ID, name: "سارة العضو", email: "member@co.test" },
    { id: OTHER_USER_ID, name: "خالد الزميل", email: "other@co.test" },
  ];
  store.members = [
    {
      id: ADMIN_MEMBER_ID,
      workspaceId: WS_ID,
      userId: ADMIN_USER_ID,
      email: "admin@co.test",
      role: "admin",
      status: "active",
      joinedAt: now,
      user: store.users[0],
      departmentMemberships: [{ departmentId: DEPT_ID, role: "head", department: { id: DEPT_ID, name: "التشغيل", color: "indigo" } }],
      planMemberships: [{ planId: PLAN_A_ID }, { planId: PLAN_B_ID }],
    },
    {
      id: MEMBER_MEMBER_ID,
      workspaceId: WS_ID,
      userId: MEMBER_USER_ID,
      email: "member@co.test",
      role: "member",
      status: "active",
      joinedAt: now,
      user: store.users[1],
      departmentMemberships: [{ departmentId: DEPT_ID, role: "member", department: { id: DEPT_ID, name: "التشغيل", color: "indigo" } }],
      planMemberships: [{ planId: PLAN_A_ID }],
    },
    {
      id: OTHER_MEMBER_ID,
      workspaceId: WS_ID,
      userId: OTHER_USER_ID,
      email: "other@co.test",
      role: "member",
      status: "active",
      joinedAt: now,
      user: store.users[2],
      departmentMemberships: [{ departmentId: DEPT_ID, role: "member", department: { id: DEPT_ID, name: "التشغيل", color: "indigo" } }],
      planMemberships: [{ planId: PLAN_A_ID }, { planId: PLAN_B_ID }],
    },
  ];
  store.departments = [{ id: DEPT_ID, workspaceId: WS_ID, name: "التشغيل", color: "indigo", icon: "building" }];
  store.plans = [
    {
      id: PLAN_A_ID,
      workspaceId: WS_ID,
      departmentId: DEPT_ID,
      name: "خطة الربع الأول",
      description: null,
      status: "active",
      startDate: now,
      endDate: future,
      createdAt: now,
      updatedAt: now,
      department: store.departments[0],
      members: [
        { workspaceMemberId: ADMIN_MEMBER_ID, role: "lead", workspaceMember: store.members[0] },
        { workspaceMemberId: MEMBER_MEMBER_ID, role: "contributor", workspaceMember: store.members[1] },
      ],
    },
    {
      id: PLAN_B_ID,
      workspaceId: WS_ID,
      departmentId: DEPT_ID,
      name: "خطة سرية للزملاء",
      description: null,
      status: "active",
      startDate: now,
      endDate: future,
      createdAt: now,
      updatedAt: now,
      department: store.departments[0],
      members: [{ workspaceMemberId: OTHER_MEMBER_ID, role: "lead", workspaceMember: store.members[2] }],
    },
  ];
  store.planGoals = [
    {
      id: GOAL_A_ID,
      planId: PLAN_A_ID,
      departmentId: DEPT_ID,
      title: "هدف مرتبط بمهام سارة",
      description: null,
      weight: 10,
      order: 0,
      status: "in_progress",
      sourceType: "management",
      toolSlug: null,
      referenceType: "management",
      referenceDetail: "التشغيل",
      startDate: now,
      dueDate: future,
      createdAt: now,
      sourceRun: null,
      department: store.departments[0],
      plan: store.plans[0],
    },
    {
      id: GOAL_B_ID,
      planId: PLAN_B_ID,
      departmentId: DEPT_ID,
      title: "هدف خاص بخالد فقط",
      description: null,
      weight: 10,
      order: 0,
      status: "in_progress",
      sourceType: "management",
      toolSlug: null,
      referenceType: "management",
      referenceDetail: "التشغيل",
      startDate: now,
      dueDate: future,
      createdAt: now,
      sourceRun: null,
      department: store.departments[0],
      plan: store.plans[1],
    },
  ];
  store.planTasks = [
    {
      id: PT_MINE_ASSIGNEE,
      planId: PLAN_A_ID,
      workspaceId: WS_ID,
      goalId: GOAL_A_ID,
      title: "مهمة سارة التنفيذية",
      description: null,
      assigneeMemberId: MEMBER_MEMBER_ID,
      assigneeName: "سارة العضو",
      followerMemberId: ADMIN_MEMBER_ID,
      followerName: "المدير العام",
      assignee: store.members[1],
      follower: store.members[0],
      dueDate: future,
      priority: "medium",
      status: "in_progress",
      progress: 30,
      weight: 50,
      cost: 1000,
      order: 0,
      createdById: ADMIN_USER_ID,
      createdAt: now,
      updatedAt: now,
      goal: store.planGoals[0],
      plan: store.plans[0],
    },
    {
      id: PT_MINE_FOLLOWER,
      planId: PLAN_A_ID,
      workspaceId: WS_ID,
      goalId: GOAL_A_ID,
      title: "مهمة تتابعها سارة فقط",
      description: null,
      assigneeMemberId: OTHER_MEMBER_ID,
      assigneeName: "خالد الزميل",
      followerMemberId: MEMBER_MEMBER_ID,
      followerName: "سارة العضو",
      assignee: store.members[2],
      follower: store.members[1],
      dueDate: future,
      priority: "high",
      status: "todo",
      progress: 0,
      weight: 25,
      cost: 500,
      order: 1,
      createdById: ADMIN_USER_ID,
      createdAt: now,
      updatedAt: now,
      goal: store.planGoals[0],
      plan: store.plans[0],
    },
    {
      id: PT_OTHER_TASK,
      planId: PLAN_B_ID,
      workspaceId: WS_ID,
      goalId: GOAL_B_ID,
      title: "مهمة خالد الخاصة",
      description: null,
      assigneeMemberId: OTHER_MEMBER_ID,
      assigneeName: "خالد الزميل",
      followerMemberId: ADMIN_MEMBER_ID,
      followerName: "المدير العام",
      assignee: store.members[2],
      follower: store.members[0],
      dueDate: future,
      priority: "high",
      status: "in_progress",
      progress: 80,
      weight: 100,
      cost: 9000,
      order: 0,
      createdById: ADMIN_USER_ID,
      createdAt: now,
      updatedAt: now,
      goal: store.planGoals[1],
      plan: store.plans[1],
    },
  ];
  store.toolRuns = [
    {
      id: RUN_ID,
      workspaceId: WS_ID,
      userId: ADMIN_USER_ID,
      departmentId: null,
      planId: null,
      toolSlug: "swot",
      title: "تحليل SWOT المشترك",
      input: "{}",
      output: "{}",
      visibility: "department",
      createdAt: now,
      updatedAt: now,
      department: null,
      permissions: [],
      plan: null,
    },
  ];
  store.swotTasks = [
    {
      id: ST_MINE_ASSIGNEE,
      goalId: SWOT_GOAL_A,
      goalIndex: 1,
      taskIndex: 1,
      title: "مهمة SWOT مسندة لسارة",
      dueDate: future,
      assignee: "سارة العضو",
      follower: "المدير العام",
      weight: 40,
      cost: 200,
      currency: "SAR",
      priority: "medium",
      status: "in_progress",
      progress: 20,
      createdBy: ADMIN_USER_ID,
      createdAt: now,
    },
    {
      id: ST_MINE_FOLLOWER,
      goalId: SWOT_GOAL_A,
      goalIndex: 1,
      taskIndex: 2,
      title: "مهمة SWOT تتابعها سارة",
      dueDate: future,
      assignee: "خالد الزميل",
      follower: "سارة العضو",
      weight: 30,
      cost: 300,
      currency: "SAR",
      priority: "normal",
      status: "not_started",
      progress: 0,
      createdBy: ADMIN_USER_ID,
      createdAt: now,
    },
    {
      id: ST_OTHER_TASK,
      goalId: SWOT_GOAL_B,
      goalIndex: 2,
      taskIndex: 1,
      title: "مهمة SWOT سرية لخالد",
      dueDate: future,
      assignee: "خالد الزميل",
      follower: "المدير العام",
      weight: 100,
      cost: 5000,
      currency: "SAR",
      priority: "high",
      status: "in_progress",
      progress: 60,
      createdBy: ADMIN_USER_ID,
      createdAt: now,
    },
  ];
  store.swotGoals = [
    {
      id: SWOT_GOAL_A,
      swotAnalysisId: RUN_ID,
      departmentId: null,
      goalText: "هدف SWOT فيه مهام سارة",
      sourceType: "tool",
      toolSlug: "swot",
      referenceDetail: "تحليل SWOT المشترك",
      createdAt: now,
      department: null,
      toolRun: store.toolRuns[0],
      tasks: [store.swotTasks[0], store.swotTasks[1]],
    },
    {
      id: SWOT_GOAL_B,
      swotAnalysisId: RUN_ID,
      departmentId: null,
      goalText: "هدف SWOT خاص بخالد",
      sourceType: "tool",
      toolSlug: "swot",
      referenceDetail: "تحليل SWOT المشترك",
      createdAt: now,
      department: null,
      toolRun: store.toolRuns[0],
      tasks: [store.swotTasks[2]],
    },
  ];
  store.swotTasks[0].goal = store.swotGoals[0];
  store.swotTasks[1].goal = store.swotGoals[0];
  store.swotTasks[2].goal = store.swotGoals[1];
}

function matchPlanTaskWhere(t: any, where: any = {}): boolean {
  if (!where) return true;
  if (where.id && t.id !== where.id) return false;
  if (where.planId !== undefined) {
    if (where.planId === null && t.planId !== null) return false;
    if (typeof where.planId === "string" && t.planId !== where.planId) return false;
    if (where.planId?.in && !where.planId.in.includes(t.planId)) return false;
  }
  if (where.goalId !== undefined) {
    if (where.goalId === null && t.goalId !== null) return false;
    if (typeof where.goalId === "string" && t.goalId !== where.goalId) return false;
  }
  if (where.workspaceId && t.workspaceId !== where.workspaceId) return false;
  if (where.assigneeMemberId !== undefined) {
    if (where.assigneeMemberId === null && t.assigneeMemberId !== null) return false;
    if (typeof where.assigneeMemberId === "string" && t.assigneeMemberId !== where.assigneeMemberId) return false;
  }
  if (where.followerMemberId !== undefined) {
    if (where.followerMemberId === null && t.followerMemberId !== null) return false;
    if (typeof where.followerMemberId === "string" && t.followerMemberId !== where.followerMemberId) return false;
  }
  if (where.assigneeName?.equals) {
    if ((t.assigneeName || "").toLowerCase() !== String(where.assigneeName.equals).toLowerCase()) return false;
  }
  if (where.followerName?.equals) {
    if ((t.followerName || "").toLowerCase() !== String(where.followerName.equals).toLowerCase()) return false;
  }
  if (Array.isArray(where.OR)) {
    if (!where.OR.some((clause: any) => matchPlanTaskWhere(t, clause))) return false;
  }
  return true;
}

vi.mock("../src/config/prisma", () => ({
  prisma: {
    // ملاحظة: نحذف $queryRawUnsafe لتشغيل مسار Prisma الموحّد مباشرة على البيانات الوهمية
    workspace: {
      findUnique: async ({ where }: any) =>
        where?.id === WS_ID ? { id: WS_ID, name: "مساحة الاختبار" } : null,
    },
    workspaceMember: {
      findFirst: async ({ where }: any = {}) =>
        store.members.find(
          (m) =>
            (!where?.workspaceId || m.workspaceId === where.workspaceId) &&
            (!where?.userId || m.userId === where.userId) &&
            (!where?.id || m.id === where.id) &&
            (!where?.status || m.status === where.status)
        ) ?? null,
      findUnique: async ({ where }: any) =>
        store.members.find((m) => m.id === where?.id) ?? null,
      findMany: async ({ where }: any = {}) =>
        store.members
          .filter(
            (m) =>
              (!where?.workspaceId || m.workspaceId === where.workspaceId) &&
              (!where?.id || m.id === where.id) &&
              (!where?.status || m.status === where.status)
          )
          .map((m) => ({
            ...m,
            assignedTasks: store.planTasks.filter((t) => t.assigneeMemberId === m.id),
          })),
    },
    user: {
      findUnique: async ({ where }: any) =>
        store.users.find((u) => u.id === where?.id) ?? null,
    },
    tool: {
      findUnique: async () => ({ slug: "swot", isEnabled: true }),
      findMany: async () => [{ slug: "swot", isEnabled: true, name: "SWOT", sortOrder: 1 }],
      createMany: async () => ({ count: 0 }),
    },
    plan: {
      findFirst: async ({ where }: any) =>
        store.plans.find((p) => p.id === where?.id && p.workspaceId === where?.workspaceId) ?? null,
      findUniqueOrThrow: async ({ where }: any) => {
        const p = store.plans.find((x) => x.id === where?.id);
        if (!p) throw new Error("Not found");
        return {
          ...p,
          goals: store.planGoals.filter((g) => g.planId === p.id),
          tasks: store.planTasks.filter((t) => t.planId === p.id),
          _count: { toolRuns: 0 },
        };
      },
      findMany: async ({ where }: any = {}) => {
        return store.plans
          .filter((p) => {
            if (where?.workspaceId && p.workspaceId !== where.workspaceId) return false;
            if (where?.tasks?.some) {
              const pTasks = store.planTasks.filter((t) => t.planId === p.id);
              if (!pTasks.some((t) => matchPlanTaskWhere(t, where.tasks.some))) return false;
            }
            return true;
          })
          .map((p) => ({
            ...p,
            goals: store.planGoals.filter((g) => g.planId === p.id),
            tasks: store.planTasks.filter((t) => t.planId === p.id),
            _count: { toolRuns: 0 },
          }));
      },
    },
    planGoal: {
      findMany: async ({ where }: any = {}) =>
        store.planGoals.filter((g) => !where?.planId?.in || where.planId.in.includes(g.planId)),
      findUnique: async ({ where }: any) =>
        store.planGoals.find((g) => g.id === where?.id) ?? null,
    },
    planTask: {
      findMany: async ({ where }: any = {}) =>
        store.planTasks.filter((t) => matchPlanTaskWhere(t, where)),
      findFirst: async ({ where }: any = {}) =>
        store.planTasks.find((t) => matchPlanTaskWhere(t, where)) ?? null,
      findUnique: async ({ where }: any) =>
        store.planTasks.find((t) => t.id === where?.id) ?? null,
      create: async ({ data }: any) => {
        const created = { id: "77777777-7777-4777-8777-777777777799", ...data, createdAt: new Date(), updatedAt: new Date() };
        store.planTasks.push(created);
        return created;
      },
      update: async ({ where, data }: any) => {
        const t = store.planTasks.find((x) => x.id === where?.id)!;
        Object.assign(t, data);
        return t;
      },
      delete: async ({ where }: any) => {
        const idx = store.planTasks.findIndex((x) => x.id === where?.id);
        const [removed] = store.planTasks.splice(idx, 1);
        return removed;
      },
    },
    toolRun: {
      findMany: async ({ where }: any = {}) =>
        store.toolRuns.filter((r) => !where?.workspaceId || r.workspaceId === where.workspaceId),
      findFirst: async ({ where }: any = {}) =>
        store.toolRuns.find((r) => {
          if (where?.workspaceId && r.workspaceId !== where.workspaceId) return false;
          if (where?.id && r.id !== where.id) return false;
          if (Array.isArray(where?.OR)) {
            return where.OR.some((c: any) => (c.id && r.id === c.id));
          }
          return true;
        }) ?? null,
    },
    swotCustomGoal: {
      findMany: async ({ where }: any = {}) =>
        store.swotGoals
          .filter((g) => {
            if (where?.swotAnalysisId?.in) return where.swotAnalysisId.in.includes(g.swotAnalysisId);
            if (typeof where?.swotAnalysisId === "string") return g.swotAnalysisId === where.swotAnalysisId;
            return true;
          })
          .map((g) => ({
            ...g,
            tasks: (g.tasks ?? []).map(({ goal: _goal, ...t }: any) => t),
          })),
      findUnique: async ({ where }: any) => {
        const g = store.swotGoals.find((x) => x.id === where?.id);
        if (!g) return null;
        return {
          ...g,
          tasks: (g.tasks ?? []).map(({ goal: _goal, ...t }: any) => t),
        };
      },
    },
    swotTask: {
      findMany: async ({ where }: any = {}) =>
        store.swotTasks
          .filter((t) => !where?.goalId || t.goalId === where.goalId)
          .map(({ goal, ...t }: any) => ({
            ...t,
            ...(goal ? { goal: { ...goal, tasks: undefined } } : {}),
          })),
      findUnique: async ({ where }: any) => {
        const found = store.swotTasks.find((t) => t.id === where?.id);
        if (!found) return null;
        const { goal, ...t } = found;
        return {
          ...t,
          ...(goal ? { goal: { ...goal, tasks: undefined } } : {}),
        };
      },
      update: async ({ where, data }: any) => {
        const found = store.swotTasks.find((x) => x.id === where?.id)!;
        Object.assign(found, data);
        const { goal, ...t } = found;
        return {
          ...t,
          ...(goal ? { goal: { ...goal, tasks: undefined } } : {}),
        };
      },
      delete: async ({ where }: any) => {
        const idx = store.swotTasks.findIndex((x) => x.id === where?.id);
        const [removed] = store.swotTasks.splice(idx, 1);
        const { goal: _goal, ...t } = removed;
        return t;
      },
    },
  },
}));

vi.mock("../src/services/workspaceService", () => ({
  getPrimaryWorkspace: vi.fn(async (userId: string) => {
    const m = store.members.find((x) => x.userId === userId);
    if (!m) return null;
    return { id: WS_ID, name: "مساحة الاختبار", role: m.role };
  }),
}));

vi.mock("../src/services/emailService", () => ({
  sendTaskAssignedEmail: vi.fn(async () => true),
  sendWorkspaceInviteEmail: vi.fn(async () => true),
}));

import express from "express";
import tasksRoutes from "../src/routes/tasksRoutes";
import goalsRoutes from "../src/routes/goalsRoutes";
import planRoutes from "../src/routes/planRoutes";
import swotTasksRoutes from "../src/routes/swotTasksRoutes";
import swotGoalsRoutes from "../src/routes/swotGoalsRoutes";
import orgRoutes from "../src/routes/orgRoutes";
import { errorHandler } from "../src/middleware/errorHandler";
import { issueSessionTokens } from "../src/services/authService";

const app = express();
app.use(express.json());
app.use("/api/tasks", tasksRoutes);
app.use("/api/goals", goalsRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/swot-tasks", swotTasksRoutes);
app.use("/api/swot-goals", swotGoalsRoutes);
app.use("/api/org", orgRoutes);
app.use(errorHandler);

let server: http.Server;
let baseUrl: string;
let adminToken: string;
let memberToken: string;

async function api(method: string, path: string, token: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Workspace-Id": WS_ID,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

beforeAll(async () => {
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
  adminToken = issueSessionTokens(ADMIN_USER_ID, "admin@co.test", "otp").token;
  memberToken = issueSessionTokens(MEMBER_USER_ID, "member@co.test", "otp").token;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  resetStore();
});

describe("تقييد صلاحيات العضو مقابل المدير عبر الـ API", () => {
  it("1) GET /api/tasks و /counts: المدير يرى كل المهام (6)؛ العضو يرى مهامه فقط (4: مسؤول أو متابع) دون مهام الآخرين", async () => {
    const adminRes = await api("GET", "/api/tasks?includeCounts=1&includeMeta=1", adminToken);
    expect(adminRes.status).toBe(200);
    expect(adminRes.json.data.tasks.map((t: any) => t.id)).toHaveLength(6);
    expect(adminRes.json.data.counts.all).toBe(6);

    const memberRes = await api("GET", "/api/tasks?includeCounts=1&includeMeta=1", memberToken);
    expect(memberRes.status).toBe(200);
    const memberIds = memberRes.json.data.tasks.map((t: any) => t.id);
    expect(memberIds).toHaveLength(4);
    expect(memberIds).toContain(PT_MINE_ASSIGNEE);
    expect(memberIds).toContain(PT_MINE_FOLLOWER);
    expect(memberIds).toContain(ST_MINE_ASSIGNEE);
    expect(memberIds).toContain(ST_MINE_FOLLOWER);
    expect(memberIds).not.toContain(PT_OTHER_TASK);
    expect(memberIds).not.toContain(ST_OTHER_TASK);

    // العدادات للعضو محسوبة من مهامه فقط (all === mine === 4)
    expect(memberRes.json.data.counts.all).toBe(4);
    expect(memberRes.json.data.counts.mine).toBe(4);

    // الخطط والأهداف في الفلاتر لا تحتوي الخطة أو الهدف الخاص بالزميل
    const metaPlanIds = memberRes.json.data.plans.map((p: any) => p.id);
    expect(metaPlanIds).not.toContain(PLAN_B_ID);
    const metaGoalIds = memberRes.json.data.goals.map((g: any) => g.id);
    expect(metaGoalIds).not.toContain(GOAL_B_ID);
    expect(metaGoalIds).not.toContain(SWOT_GOAL_B);

    // صلاحيات الصفوف للعضو: canEdit وcanDelete دائماً false، وcanEditProgress للمسؤول فقط (وليس للمتابع)
    const byId = new Map(memberRes.json.data.tasks.map((t: any) => [t.id, t]));
    expect((byId.get(PT_MINE_ASSIGNEE) as any).canEdit).toBe(false);
    expect((byId.get(PT_MINE_ASSIGNEE) as any).canDelete).toBe(false);
    expect((byId.get(PT_MINE_ASSIGNEE) as any).canEditProgress).toBe(true);
    expect((byId.get(PT_MINE_FOLLOWER) as any).canEditProgress).toBe(false);
    expect((byId.get(ST_MINE_ASSIGNEE) as any).canEdit).toBe(false);
    expect((byId.get(ST_MINE_ASSIGNEE) as any).canEditProgress).toBe(true);
    expect((byId.get(ST_MINE_FOLLOWER) as any).canEditProgress).toBe(false);
  });

  it("2) GET /api/tasks/:id: العضو يُرفض (403) عند طلب مهمة غيره بتغيير المعرّف، ويُقبل لمهامه", async () => {
    expect((await api("GET", `/api/tasks/${PT_OTHER_TASK}`, memberToken)).status).toBe(403);
    expect((await api("GET", `/api/tasks/${ST_OTHER_TASK}`, memberToken)).status).toBe(403);

    expect((await api("GET", `/api/tasks/${PT_MINE_ASSIGNEE}`, memberToken)).status).toBe(200);
    expect((await api("GET", `/api/tasks/${PT_MINE_FOLLOWER}`, memberToken)).status).toBe(200);
    expect((await api("GET", `/api/tasks/${ST_MINE_ASSIGNEE}`, memberToken)).status).toBe(200);
    expect((await api("GET", `/api/tasks/${PT_OTHER_TASK}`, adminToken)).status).toBe(200);
  });

  it("3) PATCH /api/tasks/:id: العضو يحدّث حالة/إنجاز مهمته فقط؛ يُرفض لمهمة غيره، والمتابع يشاهد فقط، وتغيير الحقول الأخرى ممنوع", async () => {
    // ✓ تحديث حالة وإنجاز مهمة هو مسؤول عنها (PlanTask و SwotTask)
    const okPlan = await api("PATCH", `/api/tasks/${PT_MINE_ASSIGNEE}`, memberToken, {
      status: "in_progress",
      progress: 65,
    });
    expect(okPlan.status).toBe(200);
    expect(store.planTasks.find((t) => t.id === PT_MINE_ASSIGNEE)!.progress).toBe(65);

    const okSwot = await api("PATCH", `/api/tasks/${ST_MINE_ASSIGNEE}`, memberToken, {
      status: "completed",
      progress: 100,
    });
    expect(okSwot.status).toBe(200);
    expect(store.swotTasks.find((t) => t.id === ST_MINE_ASSIGNEE)!.progress).toBe(100);

    // ✗ محاولة تعديل المسؤول أو الأهمية أو التاريخ أو العنوان على مهمته
    expect(
      (await api("PATCH", `/api/tasks/${PT_MINE_ASSIGNEE}`, memberToken, { assigneeMemberId: OTHER_MEMBER_ID })).status
    ).toBe(403);
    expect(
      (await api("PATCH", `/api/tasks/${PT_MINE_ASSIGNEE}`, memberToken, { importance: "high" })).status
    ).toBe(403);
    expect(
      (await api("PATCH", `/api/tasks/${PT_MINE_ASSIGNEE}`, memberToken, { dueDate: "2027-01-01" })).status
    ).toBe(403);
    expect(
      (await api("PATCH", `/api/tasks/${ST_MINE_ASSIGNEE}`, memberToken, { title: "عنوان معدل" })).status
    ).toBe(403);

    // ✗ المعني بالمتابعة يشاهد فقط — يُرفض حتى تحديث الحالة/الإنجاز
    expect(
      (await api("PATCH", `/api/tasks/${PT_MINE_FOLLOWER}`, memberToken, { progress: 50 })).status
    ).toBe(403);
    expect(
      (await api("PATCH", `/api/tasks/${ST_MINE_FOLLOWER}`, memberToken, { progress: 50 })).status
    ).toBe(403);

    // ✗ محاولة تعديل مهمة غيره مباشرة بتغيير المعرّف
    expect(
      (await api("PATCH", `/api/tasks/${PT_OTHER_TASK}`, memberToken, { progress: 99 })).status
    ).toBe(403);
    expect(
      (await api("PATCH", `/api/tasks/${ST_OTHER_TASK}`, memberToken, { progress: 99 })).status
    ).toBe(403);

    // ✓ المدير يملك صلاحية التعديل الكامل على أي مهمة
    expect(
      (await api("PATCH", `/api/tasks/${PT_OTHER_TASK}`, adminToken, { importance: "normal", title: "معدّل من المدير" })).status
    ).toBe(200);
  });

  it("4) POST و DELETE /api/tasks و /api/goals: ممنوعة على العضو (403) ومسموحة للمدير", async () => {
    const payload = {
      goalId: GOAL_A_ID,
      title: "مهمة غير مصرح بها",
      assigneeMemberId: MEMBER_MEMBER_ID,
      dueDate: "2027-02-01",
    };
    expect((await api("POST", "/api/tasks", memberToken, payload)).status).toBe(403);
    expect((await api("POST", "/api/tasks", memberToken, { linkType: "standalone", title: "مستقلة", assigneeMemberId: MEMBER_MEMBER_ID, dueDate: "2027-02-01" })).status).toBe(403);
    expect((await api("DELETE", `/api/tasks/${PT_MINE_ASSIGNEE}`, memberToken)).status).toBe(403);
    expect((await api("DELETE", `/api/tasks/${ST_MINE_ASSIGNEE}`, memberToken)).status).toBe(403);

    expect((await api("POST", "/api/goals", memberToken, { planId: PLAN_A_ID, title: "هدف غير مصرح" })).status).toBe(403);
    expect((await api("DELETE", `/api/goals/${GOAL_A_ID}`, memberToken)).status).toBe(403);

    // المدير يستطيع الإنشاء والحذف
    expect((await api("POST", "/api/tasks", adminToken, payload)).status).toBe(201);
    expect((await api("DELETE", `/api/tasks/${PT_OTHER_TASK}`, adminToken)).status).toBe(200);
  });

  it("5) GET /api/goals: العضو يرى الأهداف المرتبطة بمهامه فقط دون مهام الآخرين أو إحصاءاتهم", async () => {
    const memberGoals = await api("GET", "/api/goals", memberToken);
    expect(memberGoals.status).toBe(200);
    const ids = memberGoals.json.data.goals.map((g: any) => g.id);
    expect(ids).toContain(GOAL_A_ID);
    expect(ids).toContain(SWOT_GOAL_A);
    expect(ids).not.toContain(GOAL_B_ID);
    expect(ids).not.toContain(SWOT_GOAL_B);
    for (const g of memberGoals.json.data.goals) {
      expect(g.canEdit).toBe(false);
      expect(g.canDelete).toBe(false);
    }

    const adminGoals = await api("GET", "/api/goals", adminToken);
    expect(adminGoals.json.data.goals.map((g: any) => g.id)).toHaveLength(4);
  });

  it("6) مسارات SWOT المباشرة (/api/swot-tasks و /api/swot-goals): مقيدة بالكامل للعضو", async () => {
    const listMember = await api("GET", `/api/swot-tasks/analysis/${RUN_ID}`, memberToken);
    expect(listMember.status).toBe(200);
    expect(listMember.json.tasks.map((t: any) => t.id)).toEqual([ST_MINE_ASSIGNEE, ST_MINE_FOLLOWER]);
    expect(listMember.json.goals.map((g: any) => g.id)).toEqual([SWOT_GOAL_A]);

    // محاولة العضو تحديث حالة مهمة غيره أو مهمة يتابعها فقط → 403
    expect((await api("PATCH", `/api/swot-tasks/${ST_OTHER_TASK}/status`, memberToken, { progress: 90 })).status).toBe(403);
    expect((await api("PATCH", `/api/swot-tasks/${ST_MINE_FOLLOWER}/status`, memberToken, { progress: 90 })).status).toBe(403);
    // المسؤول يحدّث الحالة والتقدم بنجاح
    expect((await api("PATCH", `/api/swot-tasks/${ST_MINE_ASSIGNEE}/status`, memberToken, { progress: 75 })).status).toBe(200);
    // محاولة حذف أو تعديل حقل غير مسموح → 403
    expect((await api("PUT", `/api/swot-tasks/${ST_MINE_ASSIGNEE}`, memberToken, { title: "تغيير غير مسموح" })).status).toBe(403);
    expect((await api("DELETE", `/api/swot-tasks/${ST_MINE_ASSIGNEE}`, memberToken)).status).toBe(403);
    expect((await api("POST", `/api/swot-goals/${RUN_ID}`, memberToken, { goalText: "هدف جديد" })).status).toBe(403);
  });

  it("7) الخطط والأعضاء (/api/plans/:id و /api/org/members): لا كشف لخطط أو إحصاءات الآخرين", async () => {
    // خطة ليس للعضو مهام فيها → 404
    expect((await api("GET", `/api/plans/${PLAN_B_ID}`, memberToken)).status).toBe(404);
    expect((await api("GET", `/api/plans/${PLAN_A_ID}`, memberToken)).status).toBe(200);

    // /api/org/members يعيد للعضو نفسه فقط، بينما المدير يرى الجميع
    const mMembers = await api("GET", "/api/org/members", memberToken);
    expect(mMembers.status).toBe(200);
    expect(mMembers.json.data).toHaveLength(1);
    expect(mMembers.json.data[0].id).toBe(MEMBER_MEMBER_ID);

    const aMembers = await api("GET", "/api/org/members", adminToken);
    expect(aMembers.status).toBe(200);
    expect(aMembers.json.data).toHaveLength(3);
  });
});
