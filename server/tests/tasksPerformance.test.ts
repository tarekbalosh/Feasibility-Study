import { describe, it, expect, vi, beforeEach } from "vitest";
import { type Actor } from "../src/services/accessService";

const queryRawMock = vi.fn();

vi.mock("../src/config/prisma", () => ({
  prisma: {
    $queryRawUnsafe: (...args: any[]) => queryRawMock(...args),
  },
}));

import {
  queryTaskCountsSql,
  queryTasksPageSql,
  queryTaskFilterMetaSql,
  queryGoalsPageSql,
} from "../src/services/goalsTasksSql";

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
  userName: "corelogic systems",
  userEmail: "ailm4leaders@gmail.com",
  memberEmail: "ailm4leaders@gmail.com",
};

describe("أداء واستقرار استعلامات SQL لصفحة إدارة المهام وتبويب مهامي", () => {
  beforeEach(() => {
    queryRawMock.mockReset();
  });

  it("1) queryTaskCountsSql ينفّذ استعلام تجميعي واحد فقط (COUNT FILTER) بدون أي استعلام إضافي", async () => {
    queryRawMock.mockResolvedValueOnce([
      {
        all_count: 5000,
        mine_count: 120,
        overdue_count: 45,
        completed_count: 1200,
        in_progress_count: 2500,
        not_started_count: 1255,
      },
    ]);

    const res = await queryTaskCountsSql(ownerActor);
    expect(queryRawMock).toHaveBeenCalledTimes(1);
    expect(res.counts).toEqual({
      all: 5000,
      mine: 120,
      overdue: 45,
      completed: 1200,
      inProgress: 2500,
      notStarted: 1255,
    });
    // التحقق من تمرير معرّفات المستخدم (الاسم + البريد + الجزء المحلي)
    const callArgs = queryRawMock.mock.calls[0];
    expect(callArgs[0]).toContain("COUNT(*) FILTER (WHERE is_mine)");
    expect(callArgs[8]).toContain("ailm4leaders");
    expect(callArgs[8]).toContain("corelogic systems");
  });

  it("2) queryTasksPageSql يطبّق الفلترة والترقيم (LIMIT/OFFSET) في SQL باستعلام واحد ويعالج القيم الفارغة والهدف المحذوف", async () => {
    queryRawMock.mockResolvedValueOnce([
      {
        id: "t-orphan",
        title: "مهمة بهدف محذوف ودعوة معلقة",
        description: null,
        goal_id: "",
        goal_title: "هدف محذوف",
        goal_source_type: "management",
        goal_tool_slug: null,
        goal_source: "management",
        goal_reference_type: "management",
        goal_reference_detail: null,
        plan_id: "plan-1",
        plan_name: "خطة بدون قسم",
        plan_source_type: "plan",
        department_id: null,
        department_name: null,
        assignee_member_id: null,
        assignee_name: "invited@company.com",
        follower_member_id: null,
        follower_name: null,
        importance: "high",
        computed_status: "in_progress",
        computed_progress: 30,
        due_date: null,
        weight: null,
        cost: null,
        currency: "SAR",
        created_at: new Date("2026-11-01T00:00:00Z"),
        can_edit: true,
        is_mine: true,
        total_count: 1,
      },
    ]);

    const res = await queryTasksPageSql(ownerActor, {
      tab: "mine",
      q: "دعوة",
      page: 2,
      limit: 30,
    });

    expect(queryRawMock).toHaveBeenCalledTimes(1);
    const [sql, ...params] = queryRawMock.mock.calls[0];
    expect(sql).toContain("is_mine = TRUE");
    expect(sql).toContain("ILIKE");
    expect(sql).toContain("LIMIT");
    expect(sql).toContain("OFFSET");
    expect(params).toContain(30);
    expect(params).toContain(30); // offset for page 2
    expect(res.total).toBe(1);
    expect(res.tasks[0]).toMatchObject({
      id: "t-orphan",
      goalTitle: "هدف محذوف",
      departmentName: null,
      assigneeMemberId: null,
      assigneeName: "invited@company.com",
      dueDate: null,
      isMine: true,
    });
  });

  it("3) مستخدم بلا مهام في تبويب مهامي يرجع قائمة فارغة بنجاح دون أي خطأ", async () => {
    queryRawMock.mockResolvedValueOnce([]);
    const res = await queryTasksPageSql(ownerActor, { tab: "mine", page: 1, limit: 30 });
    expect(res.tasks).toEqual([]);
    expect(res.total).toBe(0);
    expect(res.hasMore).toBe(false);
  });

  it("4) التبديل السريع 20 مرة متتالية بين كل التبويبات يمر بدون أي خطأ أو تعارض", async () => {
    const tabs: Array<"all" | "mine" | "overdue"> = ["all", "mine", "overdue"];
    for (let i = 0; i < 20; i++) {
      queryRawMock.mockResolvedValueOnce([]);
      const tab = tabs[i % tabs.length];
      const res = await queryTasksPageSql(ownerActor, { tab, page: 1, limit: 30 });
      expect(res.tasks).toEqual([]);
    }
    expect(queryRawMock).toHaveBeenCalledTimes(20);
  });

  it("5) queryTaskFilterMetaSql ينفّذ استعلامين متوازيين فقط للخطط والأهداف مع تجميع الأوزان في SQL", async () => {
    queryRawMock
      .mockResolvedValueOnce([
        {
          id: "plan-1",
          name: "خطة الربع الأول",
          source_type: "plan",
          tool_slug: null,
          department_id: "dept-1",
          department_name: "التسويق",
          can_edit: true,
          start_date: null,
          end_date: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "g-1",
          title: "هدف رئيسي",
          plan_id: "plan-1",
          plan_name: "خطة الربع الأول",
          plan_source_type: "plan",
          source_type: "management",
          source: "management",
          reference_detail: "التسويق",
          can_edit: true,
          tasks_count: 4,
          weight_sum: 75,
        },
      ]);

    const res = await queryTaskFilterMetaSql(ownerActor);
    expect(queryRawMock).toHaveBeenCalledTimes(2);
    expect(res.meta.plans).toHaveLength(1);
    expect(res.meta.goals[0]).toMatchObject({
      id: "g-1",
      tasksCount: 4,
      currentWeightSum: 75,
    });
  });

  it("6) queryGoalsPageSql ينفّذ استعلام SQL واحد مجمّع مع الترقيم والملخص", async () => {
    queryRawMock.mockResolvedValueOnce([
      {
        id: "g-1",
        goal_number: 1,
        title: "هدف استراتيجي",
        description: null,
        source_type: "kpi",
        tool_slug: null,
        source: "kpi",
        reference_type: "kpi",
        reference_detail: "نمو 20%",
        source_run_id: null,
        source_run_title: null,
        source_run_tool_slug: null,
        plan_id: "plan-1",
        plan_name: "خطة التوسع",
        plan_source_type: "plan",
        department_id: "dept-1",
        department_name: "المبيعات",
        start_date: null,
        due_date: null,
        created_at: new Date("2026-10-01T00:00:00Z"),
        can_edit: true,
        tasks_count: 2,
        tasks_done: 1,
        computed_progress: 50,
        computed_status: "in_progress",
        tasks_json: [],
        filtered_total: 1,
        all_count: 1,
        completed_goals: 0,
        in_progress_goals: 1,
        not_started_goals: 0,
        avg_progress: 50,
        has_departments: true,
      },
    ]);

    const res = await queryGoalsPageSql(ownerActor, { page: 1, limit: 30 });
    expect(queryRawMock).toHaveBeenCalledTimes(1);
    expect(res.total).toBe(1);
    expect(res.goals[0].progress).toBe(50);
    expect(res.summary.avgProgress).toBe(50);
  });
});
