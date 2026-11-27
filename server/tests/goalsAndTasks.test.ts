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
  buildGoalsExcel,
  buildTasksExcel,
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

describe("إدارة الأهداف (/api/goals) وإدارة المهام (/api/tasks)", () => {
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

  it("1) يرفض إنشاء هدف بدون ربطه بخطة تشغيلية، ويقبل إنشاء هدف بمرجع «الإدارة» مرتبط بالخطة", async () => {
    await expect(
      createWorkspaceGoal(ownerActor, {
        title: "هدف بلا خطة",
        source: "management",
      })
    ).rejects.toThrow("يجب ربط الهدف بخطة تشغيلية.");

    const createdGoal = await createWorkspaceGoal(ownerActor, {
      planId: "plan-1",
      title: "رفع كفاءة الحملات الإعلانية",
      source: "management",
      sourceType: "management",
      referenceDetail: "إدارة التسويق",
    });

    expect(createdGoal.id).toBe("goal-1");
    expect(createdGoal.planId).toBe("plan-1");

    const goalsRes = await listWorkspaceGoals(ownerActor, { source: "management" });
    expect(goalsRes.total).toBe(1);
    expect(goalsRes.goals[0]).toMatchObject({
      id: "goal-1",
      goalNumber: 1,
      title: "رفع كفاءة الحملات الإعلانية",
      source: "management",
      sourceType: "management",
      referenceDetail: "إدارة التسويق",
      planId: "plan-1",
      planName: "خطة التوسع السنوية",
      tasksCount: 0,
      progress: 0,
    });
  });

  it("2) يرفض إنشاء مهمة بلا هدف، ويسمح بإضافة مهمة على الهدف وإسنادها لشخص آخر وتظهر في «مهامي» لديه", async () => {
    const goal = await createWorkspaceGoal(ownerActor, {
      planId: "plan-1",
      title: "تحسين تجربة العملاء",
      source: "kpi",
      sourceType: "kpi",
      referenceDetail: "رضا العملاء 95%",
    });

    await expect(
      createWorkspaceTasks(ownerActor, {
        title: "مهمة بلا هدف",
        dueDate: "2026-12-10",
        assigneeMemberId: "m-sara",
      })
    ).rejects.toThrow("يجب ربط المهمة بهدف.");

    const createdTaskRes = await createWorkspaceTasks(ownerActor, {
      goalId: goal.id,
      title: "إعداد استبيان رضا العملاء",
      dueDate: "2026-12-15",
      assignees: [{ memberId: "m-sara", name: "سارة العتيبي", email: "sara@company.com" }],
      importance: "high",
      weight: 40,
      cost: 5000,
    });

    expect(createdTaskRes.createdCount).toBe(1);

    // تحقق من ظهور المهمة في قائمة المهام الشاملة
    const allTasks = await listWorkspaceTasks(ownerActor, {});
    expect(allTasks.total).toBe(1);
    expect(allTasks.tasks[0]).toMatchObject({
      title: "إعداد استبيان رضا العملاء",
      goalId: goal.id,
      goalTitle: "تحسين تجربة العملاء",
      goalSource: "kpi",
      planId: "plan-1",
      planName: "خطة التوسع السنوية",
      assigneeMemberId: "m-sara",
      assigneeName: "سارة العتيبي",
      importance: "high",
      weight: 40,
      cost: 5000,
    });

    // تحقق من ظهور المهمة في تبويب «مهامي» لسارة وعدم ظهورها في «مهامي» للمدير
    const saraMine = await listWorkspaceTasks(saraActor, { tab: "mine" });
    expect(saraMine.total).toBe(1);
    expect(saraMine.tasks[0].isMine).toBe(true);

    const ownerMine = await listWorkspaceTasks(ownerActor, { tab: "mine" });
    expect(ownerMine.total).toBe(0);
  });

  it("3) يدعم الإسناد لعدة أشخاص وإضافة عدة مهام دفعة واحدة وتحديث نسبة الإنجاز المباشر", async () => {
    const goal = await createWorkspaceGoal(ownerActor, {
      planId: "plan-1",
      title: "أتمتة العمليات البيعية",
      source: "management",
    });

    // مهمتان × شخصان = 4 مهام مستقلة
    const batch = await createWorkspaceTasks(ownerActor, {
      goalId: goal.id,
      titles: ["تجهيز نظام CRM", "تدريب فريق المبيعات"],
      assignees: [
        { memberId: "m-sara", name: "سارة العتيبي" },
        { memberId: "m-khalid", name: "خالد القحطاني" },
      ],
      dueDate: "2026-12-20",
      importance: "medium",
    });

    expect(batch.createdCount).toBe(4);

    // تحديث حالة المهمة الأولى لسارة إلى مكتملة (100%)
    await updateWorkspaceTask(saraActor, batch.ids[0], {
      status: "completed",
    });

    const goalsAfter = await listWorkspaceGoals(ownerActor, {});
    expect(goalsAfter.goals[0].tasksCount).toBe(4);
    expect(goalsAfter.goals[0].tasksDone).toBe(1);
    expect(goalsAfter.goals[0].progress).toBe(25);
    expect(goalsAfter.goals[0].status).toBe("in_progress");
  });

  it("4) يصدّر ملفات Excel للأهداف والمهام بنجاح", async () => {
    const goal = await createWorkspaceGoal(ownerActor, {
      planId: "plan-1",
      title: "هدف التصدير",
      source: "management",
    });
    await createWorkspaceTasks(ownerActor, {
      goalId: goal.id,
      title: "مهمة التصدير",
      dueDate: "2026-12-25",
      assigneeMemberId: "m-owner",
    });

    const goalsExcel = await buildGoalsExcel(ownerActor, {});
    expect(goalsExcel.buffer.byteLength).toBeGreaterThan(100);
    expect(goalsExcel.filename).toContain("goals-");

    const tasksExcel = await buildTasksExcel(ownerActor, {});
    expect(tasksExcel.buffer.byteLength).toBeGreaterThan(100);
    expect(tasksExcel.filename).toContain("tasks-");
  });

  it("5) يتحقق من التواريخ والمرجع المخصص (custom) وإلزامية الإدارة / القسم عند مرجع الإدارة", async () => {
    await expect(
      createWorkspaceGoal(ownerActor, {
        planId: "plan-1",
        title: "هدف بتاريخ غير صالح",
        source: "kpi",
        startDate: "2026-10-10",
        dueDate: "2026-10-01",
      })
    ).rejects.toThrow("تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو مساوياً له.");

    await expect(
      createWorkspaceGoal(ownerActor, {
        planId: "plan-1",
        title: "هدف بمرجع مخصص فارغ",
        source: "custom",
        sourceType: "custom",
        referenceDetail: "   ",
      })
    ).rejects.toThrow("اسم المرجع المخصص مطلوب.");

    await expect(
      createWorkspaceGoal(ownerActor, {
        planId: "plan-1",
        title: "هدف إدارة بدون قسم محدد",
        source: "management",
        sourceType: "management",
        departmentId: null,
      })
    ).rejects.toThrow("يرجى اختيار الإدارة / القسم.");

    const customGoal = await createWorkspaceGoal(ownerActor, {
      planId: "plan-1",
      title: "هدف بمرجع مخصص",
      source: "custom",
      sourceType: "custom",
      referenceDetail: "  توصية   مجلس الإدارة  ",
    });
    expect(customGoal.id).toBeTruthy();

    const filteredCustom = await listWorkspaceGoals(ownerActor, { source: "custom" });
    expect(filteredCustom.total).toBe(1);
    expect(filteredCustom.goals[0]).toMatchObject({
      sourceType: "custom",
      source: "custom",
      referenceDetail: "توصية مجلس الإدارة",
    });

    const filteredByLabel = await listWorkspaceGoals(ownerActor, {
      source: "custom:توصية مجلس الإدارة",
    });
    expect(filteredByLabel.total).toBe(1);
  });
});
