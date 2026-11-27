import { describe, it, expect } from "vitest";
import { computePlanAccess, type Actor } from "../src/services/accessService";
import {
  buildSheet,
  resolveGoalSourceMeta,
  type SheetGoalInput,
  type SheetPlanInput,
  type SheetTaskInput,
} from "../src/services/sheetBuilder";
import { applyFilters } from "../src/services/sheetService";
import { normalizeGoalSource, cleanCustomSourceLabel } from "../src/services/planService";

const admin: Actor = {
  userId: "u-admin",
  workspaceId: "ws",
  memberId: "m-admin",
  role: "owner",
  isAdmin: true,
  canWrite: true,
  departmentIds: [],
  headOfDepartmentIds: [],
  planIds: [],
};

const planRow = { id: "p1", workspaceId: "ws", departmentId: "dep1", members: [] };
const plan: SheetPlanInput = {
  id: "p1",
  name: "خطة الربع الأول",
  status: "active",
  department: { id: "dep1", name: "إدارة التسويق" },
};

const goals: SheetGoalInput[] = [
  {
    id: "g-swot",
    title: "التوسع في السوق المحلي",
    weight: 1,
    order: 0,
    status: "in_progress",
    sourceType: "tool",
    toolSlug: "swot",
    referenceType: "swot",
    referenceDetail: "تحليل SWOT الرئيسي",
    sourceRun: { id: "r-swot", title: "تحليل SWOT الرئيسي", toolSlug: "swot" },
  },
  {
    id: "g-mgmt",
    title: "إعادة هيكلة فريق المبيعات",
    weight: 1,
    order: 1,
    status: "not_started",
    sourceType: "management",
    toolSlug: null,
    referenceType: "management",
    referenceDetail: "إدارة المبيعات",
    sourceRun: null,
  },
  {
    id: "g-kpi",
    title: "رفع معدل الاحتفاظ بالعملاء",
    weight: 1,
    order: 2,
    status: "in_progress",
    sourceType: "kpi",
    toolSlug: null,
    referenceType: "kpi",
    referenceDetail: "معدل احتفاظ 90%",
    sourceRun: null,
  },
  {
    id: "g-legacy",
    title: "هدف قديم قبل الترحيل",
    weight: 1,
    order: 3,
    status: "not_started",
    sourceType: null,
    toolSlug: null,
    referenceType: null,
    referenceDetail: null,
    sourceRun: { id: "r-old", title: "تحليل قديم", toolSlug: "swot" },
  },
];

const mkTask = (id: string, goalId: string, cost: number): SheetTaskInput => ({
  id,
  goalId,
  title: `مهمة ${id}`,
  assigneeMemberId: "m-admin",
  assigneeName: "أحمد",
  followerMemberId: null,
  followerName: null,
  assignee: { id: "m-admin", name: "أحمد" },
  follower: null,
  dueDate: null,
  priority: "medium",
  status: "in_progress",
  progress: 50,
  weight: 100,
  cost,
  need: null,
  party: null,
  order: 0,
});

const tasks: SheetTaskInput[] = [
  mkTask("t1", "g-swot", 1000),
  mkTask("t2", "g-mgmt", 2000),
  mkTask("t3", "g-kpi", 3000),
  mkTask("t4", "g-legacy", 500),
];

const build = () =>
  buildSheet({
    actor: admin,
    access: computePlanAccess(admin, planRow),
    plan,
    goals,
    tasks,
  });

describe("مرجع الهدف (source_type) والتصفية حسب المرجع", () => {
  it("1) يحلّ مرجع الهدف بشكل صحيح لـ SWOT و الإدارة و KPI والأهداف القديمة", () => {
    const swotMeta = resolveGoalSourceMeta(goals[0]);
    expect(swotMeta).toMatchObject({
      sourceType: "tool",
      toolSlug: "swot",
      source: "swot",
      referenceType: "swot",
    });

    const mgmtMeta = resolveGoalSourceMeta(goals[1]);
    expect(mgmtMeta).toMatchObject({
      sourceType: "management",
      toolSlug: null,
      source: "management",
      referenceType: "management",
    });

    const kpiMeta = resolveGoalSourceMeta(goals[2]);
    expect(kpiMeta).toMatchObject({
      sourceType: "kpi",
      toolSlug: null,
      source: "kpi",
      referenceType: "kpi",
    });

    const legacyMeta = resolveGoalSourceMeta(goals[3]);
    expect(legacyMeta).toMatchObject({
      sourceType: "tool",
      toolSlug: "swot",
      source: "swot",
      referenceType: "swot",
    });
  });

  it("2) جميع المراجع (الافتراضي) يعرض كل الأهداف والمهام ويحسب الموازنة الكاملة", () => {
    const sheet = applyFilters(build(), {});
    expect(sheet.rows).toHaveLength(4);
    expect(sheet.totals.goals).toBe(4);
    expect(sheet.totals.budget).toBe(6500);
  });

  it("3) التصفية بمرجع SWOT تعرض أهداف SWOT فقط (بما فيها الأهداف القديمة المرحّلة)", () => {
    const sheet = applyFilters(build(), { source: "swot" });
    expect(sheet.rows.map((r) => r.goalId)).toEqual(["g-swot", "g-legacy"]);
    expect(sheet.totals.goals).toBe(2);
    expect(sheet.totals.budget).toBe(1500);
  });

  it("4) التصفية بمرجع الإدارة (management) تعرض أهداف الإدارة فقط وتفصيلها اسم الإدارة", () => {
    const sheet = applyFilters(build(), { source: "management" });
    expect(sheet.rows.map((r) => r.goalId)).toEqual(["g-mgmt"]);
    expect(sheet.rows[0].referenceType).toBe("management");
    expect(sheet.rows[0].referenceDetail).toBe("إدارة المبيعات");
    expect(sheet.totals.budget).toBe(2000);
  });

  it("5) التصفية بمرجع KPI تعرض أهداف مؤشرات الأداء فقط وتفصيلها اسم المؤشر", () => {
    const sheet = applyFilters(build(), { source: "kpi" });
    expect(sheet.rows.map((r) => r.goalId)).toEqual(["g-kpi"]);
    expect(sheet.rows[0].referenceType).toBe("kpi");
    expect(sheet.rows[0].referenceDetail).toBe("معدل احتفاظ 90%");
    expect(sheet.totals.budget).toBe(3000);
  });

  it("6) يدعم المعامل القديم (tool) للتوافق مع الروابط المحفوظة", () => {
    const sheet = applyFilters(build(), { tool: "kpi" });
    expect(sheet.rows.map((r) => r.goalId)).toEqual(["g-kpi"]);
  });

  it("7) عند اختيار مرجع لا توجد له نتائج يعيد قائمة فارغة ومجاميع صفرية", () => {
    const sheet = applyFilters(build(), { source: "porter" });
    expect(sheet.rows).toEqual([]);
    expect(sheet.totals).toEqual({ budget: 0, rows: 0, goals: 0 });
  });

  it("8) البحث النصي (q) يشمل نص مرجع الهدف وتفصيله", () => {
    const bySourceLabel = applyFilters(build(), { q: "الإدارة" });
    expect(bySourceLabel.rows.map((r) => r.goalId)).toEqual(["g-mgmt"]);

    const byDetail = applyFilters(build(), { q: "معدل احتفاظ 90%" });
    expect(byDetail.rows.map((r) => r.goalId)).toEqual(["g-kpi"]);
  });

  it("9) normalizeGoalSource يضبط sourceType و toolSlug عند إضافة أو تعديل هدف", () => {
    expect(normalizeGoalSource({ source: "management" })).toEqual({
      sourceType: "management",
      toolSlug: null,
      referenceType: "management",
    });
    expect(normalizeGoalSource({ source: "kpi" })).toEqual({
      sourceType: "kpi",
      toolSlug: null,
      referenceType: "kpi",
    });
    expect(normalizeGoalSource({ source: "pest" })).toEqual({
      sourceType: "tool",
      toolSlug: "pest",
      referenceType: "pest",
    });
    expect(normalizeGoalSource({ source: "custom" })).toEqual({
      sourceType: "custom",
      toolSlug: null,
      referenceType: "custom",
    });
    expect(normalizeGoalSource({ source: "custom:مجلس الإدارة" })).toEqual({
      sourceType: "custom",
      toolSlug: null,
      referenceType: "custom",
    });
  });

  it("10) يدعم المرجع المخصص (custom) وتنظيف المسافات والتصفية به وباسمه المحدد", () => {
    expect(cleanCustomSourceLabel("   مجلس   الإدارة   ")).toBe("مجلس الإدارة");
    expect(cleanCustomSourceLabel("   ")).toBeNull();
    expect(cleanCustomSourceLabel("أ".repeat(80))?.length).toBe(60);

    const customGoals: SheetGoalInput[] = [
      ...goals,
      {
        id: "g-custom-1",
        title: "تطبيق توصيات اللجنة",
        weight: 1,
        order: 4,
        status: "not_started",
        department: { id: "dep2", name: "المالية" },
        sourceType: "custom",
        toolSlug: null,
        referenceType: "custom",
        referenceDetail: "مجلس الإدارة",
        sourceRun: null,
      },
      {
        id: "g-custom-2",
        title: "الامتثال التنظيمي",
        weight: 1,
        order: 5,
        status: "not_started",
        department: null,
        sourceType: "custom",
        toolSlug: null,
        referenceType: "custom",
        referenceDetail: "Board Review",
        sourceRun: null,
      },
    ];

    const customTasks: SheetTaskInput[] = [
      ...tasks,
      mkTask("t5", "g-custom-1", 400),
      mkTask("t6", "g-custom-2", 600),
    ];

    const built = buildSheet({
      actor: admin,
      access: computePlanAccess(admin, planRow),
      plan,
      goals: customGoals,
      tasks: customTasks,
    });

    // حقل القسم على مستوى الهدف يظهر في صف الهدف دون تعديل قسم الخطة
    const rowCustom1 = built.rows.find((r) => r.goalId === "g-custom-1")!;
    expect(rowCustom1.departmentId).toBe("dep2");
    expect(rowCustom1.departmentName).toBe("المالية");
    expect(rowCustom1.sourceType).toBe("custom");
    expect(rowCustom1.referenceDetail).toBe("مجلس الإدارة");

    // التصفية بـ "أخرى / مخصص" تعيد كل الأهداف المخصصة
    const allCustom = applyFilters(built, { source: "custom" });
    expect(allCustom.rows.map((r) => r.goalId)).toEqual(["g-custom-1", "g-custom-2"]);
    expect(allCustom.totals.budget).toBe(1000);

    // التصفية بمرجع مخصص محدد غير حساسة لحالة الأحرف والمسافات
    const specificCustom = applyFilters(built, { source: "custom:  board   review " });
    expect(specificCustom.rows.map((r) => r.goalId)).toEqual(["g-custom-2"]);
    expect(specificCustom.totals.budget).toBe(600);
  });
});
