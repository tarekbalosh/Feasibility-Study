import { describe, it, expect, vi, beforeEach } from "vitest";
import { type Actor } from "../src/services/accessService";

const mockPlans: any[] = [];
const mockPlanGoals: any[] = [];
const mockPlanTasks: any[] = [];
const mockToolRuns: any[] = [];
const mockCustomGoals: any[] = [];
const mockSwotTasks: any[] = [];
const mockMembers: any[] = [
  {
    id: "m-owner",
    workspaceId: "ws-1",
    userId: "u-owner",
    email: "owner@company.com",
    role: "owner",
    status: "active",
    user: { id: "u-owner", name: "مدير المنصة", email: "owner@company.com", avatar: null },
  },
  {
    id: "m-sara",
    workspaceId: "ws-1",
    userId: "u-sara",
    email: "sara@company.com",
    role: "member",
    status: "active",
    user: { id: "u-sara", name: "سارة العتيبي", email: "sara@company.com", avatar: null },
  },
  {
    id: "m-khalid",
    workspaceId: "ws-1",
    userId: "u-khalid",
    email: "khalid@company.com",
    role: "member",
    status: "active",
    user: { id: "u-khalid", name: "خالد القحطاني", email: "khalid@company.com", avatar: null },
  },
];

vi.mock("../src/services/emailService", () => ({
  sendTaskAssignedEmail: vi.fn().mockResolvedValue(true),
  sendWorkspaceInviteEmail: vi.fn().mockResolvedValue(true),
}));

vi.mock("../src/config/prisma", () => {
  return {
    prisma: {
      $transaction: vi.fn(async (ops: any) => {
        if (typeof ops === "function") return ops({});
        return Promise.all(ops);
      }),
      workspace: {
        findUnique: vi.fn(async () => ({ id: "ws-1", name: "شركة جدوى" })),
      },
      user: {
        findUnique: vi.fn(async ({ where }: any) => {
          const m = mockMembers.find((item) => item.userId === where.id);
          return m ? m.user : { id: where.id, name: "مستخدم", email: "user@company.com" };
        }),
      },
      department: {
        findFirst: vi.fn(async () => ({ id: "dept-1", name: "إدارة التسويق" })),
        findUnique: vi.fn(async () => ({ id: "dept-1", name: "إدارة التسويق" })),
      },
      workspaceMember: {
        findFirst: vi.fn(async ({ where }: any) =>
          mockMembers.find((m) => m.id === where.id && m.workspaceId === where.workspaceId) || null
        ),
        findUnique: vi.fn(async ({ where }: any) => {
          const email = where?.workspaceId_email?.email;
          return mockMembers.find((m) => m.email === email) || null;
        }),
      },
      workspaceInvite: {
        findFirst: vi.fn(async () => null),
        create: vi.fn(async ({ data }: any) => ({ id: "inv-1", ...data })),
      },
      plan: {
        findMany: vi.fn(async () => mockPlans),
        findFirst: vi.fn(async ({ where }: any) => mockPlans.find((p) => p.id === where.id) || null),
        findUnique: vi.fn(async ({ where }: any) => mockPlans.find((p) => p.id === where.id) || null),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = mockPlans.findIndex((p) => p.id === where.id);
          if (idx >= 0) mockPlans[idx] = { ...mockPlans[idx], ...data };
          return mockPlans[idx];
        }),
      },
      toolRun: {
        findMany: vi.fn(async () => mockToolRuns),
        findFirst: vi.fn(async () => null),
        findUnique: vi.fn(async () => null),
      },
      planGoal: {
        findMany: vi.fn(async () => mockPlanGoals),
        findFirst: vi.fn(async ({ where }: any) => {
          const list = mockPlanGoals.filter((g) => g.planId === where.planId);
          return list[list.length - 1] || null;
        }),
        findUnique: vi.fn(async ({ where }: any) => {
          const g = mockPlanGoals.find((item) => item.id === where.id);
          if (!g) return null;
          const p = mockPlans.find((item) => item.id === g.planId);
          return { ...g, plan: p || { id: g.planId, name: "خطة الربع الأول" } };
        }),
        create: vi.fn(async ({ data }: any) => {
          const record = {
            id: `goal-${mockPlanGoals.length + 1}`,
            ...data,
            sourceRun: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mockPlanGoals.push(record);
          return record;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = mockPlanGoals.findIndex((g) => g.id === where.id);
          if (idx >= 0) mockPlanGoals[idx] = { ...mockPlanGoals[idx], ...data };
          return mockPlanGoals[idx];
        }),
        delete: vi.fn(async ({ where }: any) => {
          const idx = mockPlanGoals.findIndex((g) => g.id === where.id);
          if (idx >= 0) mockPlanGoals.splice(idx, 1);
          return {};
        }),
      },
      planTask: {
        findMany: vi.fn(async () =>
          mockPlanTasks.map((t) => ({
            ...t,
            assignee: mockMembers.find((m) => m.id === t.assigneeMemberId) || null,
            follower: mockMembers.find((m) => m.id === t.followerMemberId) || null,
          }))
        ),
        findFirst: vi.fn(async ({ where }: any) => {
          const list = mockPlanTasks.filter((t) => t.planId === where.planId);
          return list[list.length - 1] || null;
        }),
        findUnique: vi.fn(async ({ where }: any) => {
          const t = mockPlanTasks.find((item) => item.id === where.id);
          if (!t) return null;
          return {
            ...t,
            assignee: mockMembers.find((m) => m.id === t.assigneeMemberId) || null,
            goal: mockPlanGoals.find((g) => g.id === t.goalId) || null,
            plan: mockPlans.find((p) => p.id === t.planId) || null,
          };
        }),
        create: vi.fn(async ({ data }: any) => {
          const record = {
            id: `task-${mockPlanTasks.length + 1}`,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          mockPlanTasks.push(record);
          return record;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = mockPlanTasks.findIndex((t) => t.id === where.id);
          if (idx >= 0) mockPlanTasks[idx] = { ...mockPlanTasks[idx], ...data };
          return mockPlanTasks[idx];
        }),
        delete: vi.fn(async ({ where }: any) => {
          const idx = mockPlanTasks.findIndex((t) => t.id === where.id);
          if (idx >= 0) mockPlanTasks.splice(idx, 1);
          return {};
        }),
        deleteMany: vi.fn(async ({ where }: any) => {
          for (let i = mockPlanTasks.length - 1; i >= 0; i--) {
            if (mockPlanTasks[i].goalId === where.goalId) mockPlanTasks.splice(i, 1);
          }
          return { count: 1 };
        }),
      },
      swotCustomGoal: {
        findMany: vi.fn(async () => mockCustomGoals),
        findUnique: vi.fn(async () => null),
      },
      swotTask: {
        findMany: vi.fn(async () => mockSwotTasks),
        findUnique: vi.fn(async () => null),
      },
    },
  };
});

import {
  createWorkspaceGoal,
  listWorkspaceGoals,
  createWorkspaceTasks,
  listWorkspaceTasks,
  updateWorkspaceTask,
  deleteWorkspaceTask,
} from "../src/services/goalsTasksService";

const ownerActor: Actor = {
  userId: "u-owner",
  workspaceId: "ws-1",
  memberId: "m-owner",
  role: "owner",
  isAdmin: true,
  canWrite: true,
  departmentIds: ["dept-1"],
  headOfDepartmentIds: ["dept-1"],
  planIds: ["plan-1"],
};

const saraActor: Actor = {
  userId: "u-sara",
  workspaceId: "ws-1",
  memberId: "m-sara",
  role: "member",
  isAdmin: false,
  canWrite: true,
  departmentIds: ["dept-1"],
  headOfDepartmentIds: [],
  planIds: ["plan-1"],
};

const khalidActor: Actor = {
  userId: "u-khalid",
  workspaceId: "ws-1",
  memberId: "m-khalid",
  role: "member",
  isAdmin: false,
  canWrite: true,
  departmentIds: [],
  headOfDepartmentIds: [],
  planIds: [],
};

const viewerActor: Actor = { ...khalidActor, canWrite: false };

const baseTask = {
  title: "مهمة تجريبية",
  dueDate: "2026-12-20",
  assignees: [{ memberId: "m-sara", name: "سارة العتيبي", email: "sara@company.com" }],
};

async function makeGoal(title = "هدف رئيسي") {
  return createWorkspaceGoal(ownerActor, {
    planId: "plan-1",
    title,
    source: "management",
    sourceType: "management",
    referenceDetail: "إدارة التسويق",
  });
}

describe("المهام المستقلة (linkType = standalone)", () => {
  beforeEach(() => {
    mockPlans.length = 0;
    mockPlanGoals.length = 0;
    mockPlanTasks.length = 0;
    mockToolRuns.length = 0;
    mockCustomGoals.length = 0;
    mockSwotTasks.length = 0;
    mockPlans.push({
      id: "plan-1",
      workspaceId: "ws-1",
      departmentId: "dept-1",
      name: "خطة التوسع السنوية",
      status: "active",
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-12-31"),
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-01-01"),
      department: { id: "dept-1", name: "إدارة التسويق" },
      members: [
        { workspaceMemberId: "m-owner", role: "lead" },
        { workspaceMemberId: "m-sara", role: "contributor" },
      ],
    });
  });

  it("1) المهمة «المرتبطة بهدف» تتطلب هدفاً صالحاً وتُحفظ مع الخطة والهدف", async () => {
    await expect(
      createWorkspaceTasks(ownerActor, { ...baseTask, linkType: "goal" })
    ).rejects.toThrow("يجب ربط المهمة بهدف.");
    // التوافق مع العملاء القدامى: غياب linkType يعني «مرتبطة بهدف»
    await expect(createWorkspaceTasks(ownerActor, { ...baseTask })).rejects.toThrow(
      "يجب ربط المهمة بهدف."
    );
    await expect(
      createWorkspaceTasks(ownerActor, { ...baseTask, linkType: "goal", goalId: "goal-missing" })
    ).rejects.toThrow();

    const goal = await makeGoal();
    const res = await createWorkspaceTasks(ownerActor, {
      ...baseTask,
      linkType: "goal",
      goalId: goal.id,
      weight: 40,
    });
    expect(res.createdCount).toBe(1);
    expect(mockPlanTasks[0]).toMatchObject({ goalId: goal.id, planId: "plan-1", weight: 40 });
  });

  it("2) المهمة «المستقلة» تُنشأ للمالك/المدير بلا هدف ولا خطة ولا وزن، وتُرفض للعضو", async () => {
    await expect(
      createWorkspaceTasks(saraActor, { ...baseTask, linkType: "standalone" })
    ).rejects.toThrow("للمالك والمدير فقط");

    const res = await createWorkspaceTasks(ownerActor, {
      ...baseTask,
      linkType: "standalone",
      weight: 40, // يُتجاهل: الوزن حصّة داخل هدف
      cost: 1200,
    });
    expect(res.createdCount).toBe(1);
    expect(mockPlanTasks[0]).toMatchObject({
      goalId: null,
      planId: null,
      workspaceId: "ws-1",
      weight: null,
      cost: 1200,
      createdById: "u-owner",
    });
  });

  it("3) الخادم يرفض الطلبات المخالفة: goalId مع «مستقلة»، نوع غير صالح، أو غير المدير", async () => {
    const goal = await makeGoal();
    await expect(
      createWorkspaceTasks(ownerActor, { ...baseTask, linkType: "standalone", goalId: goal.id })
    ).rejects.toThrow("لا يمكن تحديد هدف لمهمة مستقلة");
    await expect(
      createWorkspaceTasks(ownerActor, { ...baseTask, linkType: "weird" })
    ).rejects.toThrow("نوع ارتباط المهمة غير صالح");
    await expect(
      createWorkspaceTasks(viewerActor, { ...baseTask, linkType: "standalone" })
    ).rejects.toThrow("للمالك والمدير فقط");
    expect(mockPlanTasks).toHaveLength(0);
  });

  it("4) المهام المستقلة لا تؤثر على تقدّم الهدف ولا أوزانه", async () => {
    const goal = await makeGoal();
    await createWorkspaceTasks(ownerActor, {
      ...baseTask,
      title: "مرتبطة",
      linkType: "goal",
      goalId: goal.id,
      weight: 100,
      progress: 0,
    });
    await createWorkspaceTasks(ownerActor, {
      ...baseTask,
      title: "مستقلة منجزة",
      linkType: "standalone",
      status: "completed",
    });

    const goals = await listWorkspaceGoals(ownerActor, {});
    expect(goals.goals[0]).toMatchObject({ id: goal.id, tasksCount: 1, tasksDone: 0, progress: 0 });
    expect(goals.goals[0].tasks.map((t: any) => t.title)).toEqual(["مرتبطة"]);
  });

  it("5) الظهور: المسؤول والمعني بالمتابعة والمدير فقط، وفلتر «مستقلة» و«مرتبطة»", async () => {
    const goal = await makeGoal();
    await createWorkspaceTasks(ownerActor, { ...baseTask, title: "مرتبطة", linkType: "goal", goalId: goal.id });
    // أنشأها المدير وأسندها لسارة
    await createWorkspaceTasks(ownerActor, { ...baseTask, title: "مستقلة لسارة", linkType: "standalone" });
    // أنشأها المدير وأسندها لخالد
    await createWorkspaceTasks(ownerActor, {
      ...baseTask,
      title: "مستقلة لخالد",
      linkType: "standalone",
      assignees: [{ memberId: "m-khalid", name: "خالد القحطاني", email: "khalid@company.com" }],
    });

    const asOwner = await listWorkspaceTasks(ownerActor, {});
    expect(asOwner.total).toBe(3); // المدير يرى الكل ولا تختفي المستقلة
    const standaloneOnly = await listWorkspaceTasks(ownerActor, { linkType: "standalone" });
    expect(standaloneOnly.tasks.every((t) => t.isStandalone && t.goalId === null && t.planId === null)).toBe(true);
    expect(standaloneOnly.total).toBe(2);
    const linkedOnly = await listWorkspaceTasks(ownerActor, { linkType: "goal" });
    expect(linkedOnly.tasks.map((t) => t.title)).toEqual(["مرتبطة"]);

    const asSara = await listWorkspaceTasks(saraActor, { linkType: "standalone" });
    expect(asSara.tasks.map((t) => t.title)).toEqual(["مستقلة لسارة"]);
    expect(asSara.tasks[0].isMine).toBe(true);

    const asKhalid = await listWorkspaceTasks(khalidActor, { linkType: "standalone" });
    expect(asKhalid.tasks.map((t) => t.title)).toEqual(["مستقلة لخالد"]);

    // مستخدم غير معني لا يراها
    const stranger: Actor = { ...khalidActor, userId: "u-other", memberId: "m-other" };
    const asStranger = await listWorkspaceTasks(stranger, { linkType: "standalone" });
    expect(asStranger.total).toBe(0);
  });

  it("6) التحويل بين «مستقلة» و«مرتبطة بهدف» يُعيد حساب تقدّم الهدف", async () => {
    const goal = await makeGoal();
    const { ids } = await createWorkspaceTasks(ownerActor, {
      ...baseTask,
      linkType: "standalone",
      status: "completed",
    });

    // مستقلة ← مرتبطة: تدخل في حساب الهدف (وتتطلب هدفاً)
    await expect(
      updateWorkspaceTask(ownerActor, ids[0], { linkType: "goal" })
    ).rejects.toThrow("يجب ربط المهمة بهدف.");
    await updateWorkspaceTask(ownerActor, ids[0], { linkType: "goal", goalId: goal.id, weight: 100 });
    expect(mockPlanTasks[0]).toMatchObject({ goalId: goal.id, planId: "plan-1", weight: 100 });
    let goals = await listWorkspaceGoals(ownerActor, {});
    expect(goals.goals[0]).toMatchObject({ tasksCount: 1, tasksDone: 1, progress: 100 });

    // مرتبطة ← مستقلة: تخرج من حساب الهدف ويُفرَّغ وزنها
    await updateWorkspaceTask(ownerActor, ids[0], { linkType: "standalone" });
    expect(mockPlanTasks[0]).toMatchObject({ goalId: null, planId: null, workspaceId: "ws-1", weight: null });
    goals = await listWorkspaceGoals(ownerActor, {});
    expect(goals.goals[0]).toMatchObject({ tasksCount: 0, progress: 0 });

    // رفض إرسال هدف مع «مستقلة» عند التعديل
    await expect(
      updateWorkspaceTask(ownerActor, ids[0], { linkType: "standalone", goalId: goal.id })
    ).rejects.toThrow("لا يمكن تحديد هدف لمهمة مستقلة");
  });

  it("7) صلاحيات تعديل/حذف المهمة المستقلة: المالك/المدير فقط؛ والمسؤول يحدّث التقدّم فقط", async () => {
    const { ids } = await createWorkspaceTasks(ownerActor, { ...baseTask, linkType: "standalone" });

    // سارة (المسؤولة) تحدّث التقدّم فقط
    await updateWorkspaceTask(saraActor, ids[0], { progress: 60 });
    expect(mockPlanTasks[0].progress).toBe(60);
    await expect(updateWorkspaceTask(saraActor, ids[0], { title: "تغيير" })).rejects.toThrow("حالة المهمة ونسبة إنجازها فقط");
    await expect(deleteWorkspaceTask(saraActor, ids[0])).rejects.toThrow("للمالك والمدير فقط");

    // غير معني: لا يملك صلاحية الوصول
    const stranger: Actor = { ...khalidActor, userId: "u-other", memberId: "m-other" };
    await expect(updateWorkspaceTask(stranger, ids[0], { progress: 10 })).rejects.toThrow();

    await deleteWorkspaceTask(ownerActor, ids[0]);
    expect(mockPlanTasks).toHaveLength(0);
  });
});
