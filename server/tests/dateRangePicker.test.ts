import { describe, it, expect } from "vitest";
import {
  DEFAULT_DATE_RANGE_PRESETS,
  getPresetRanges,
  groupPresets,
  getMonthRange,
  getMonthHighlightState,
  isMonthDisabled,
  applyManualDayClick,
  parseInputDate,
  formatInputDate,
  formatDisplayRange,
  formatRangeLabelFromIso,
  formatIsoDate,
  parseIsoDate,
  getCalendarDays,
  type ManualSelectionState,
} from "../../src/components/ui/filters/dateRangeUtils";
import { applyFilters } from "../src/services/sheetService";
import type { SheetResult } from "../src/services/sheetBuilder";

describe("DateRangePicker presets (الحالي / السابق / القادم)", () => {
  // السبت 14 نوفمبر 2026
  const refNow = new Date(2026, 10, 14, 15, 30, 45, 123);

  it("groups presets into current, past, and future", () => {
    const groups = groupPresets(DEFAULT_DATE_RANGE_PRESETS);
    expect(groups.map((g) => g.label)).toEqual(["الحالي", "السابق", "القادم"]);
    expect(groups[0].presets.map((p) => p.label)).toEqual(["اليوم", "هذا الأسبوع", "هذا الشهر"]);
    expect(groups[1].presets.map((p) => p.label)).toEqual([
      "أمس",
      "الأسبوع الماضي",
      "الشهر الماضي",
      "آخر 7 أيام",
      "آخر 30 يومًا",
    ]);
    expect(groups[2].presets.map((p) => p.label)).toEqual([
      "غدًا",
      "الأسبوع القادم",
      "الشهر القادم",
      "الـ 7 أيام القادمة",
      "الـ 30 يومًا القادمة",
    ]);
  });

  it("computes current presets (اليوم، هذا الأسبوع السبت-الجمعة، هذا الشهر)", () => {
    const ranges = getPresetRanges(refNow);

    expect(formatIsoDate(ranges.today.start)).toBe("2026-11-14");
    expect(formatIsoDate(ranges.today.end)).toBe("2026-11-14");
    expect(ranges.today.start.getHours()).toBe(0);
    expect(ranges.today.end.getHours()).toBe(23);
    expect(ranges.today.end.getMilliseconds()).toBe(999);

    // السبت 14 نوفمبر إلى الجمعة 20 نوفمبر
    expect(formatIsoDate(ranges.this_week.start)).toBe("2026-11-14");
    expect(formatIsoDate(ranges.this_week.end)).toBe("2026-11-20");
    expect(ranges.this_week.start.getDay()).toBe(6); // السبت
    expect(ranges.this_week.end.getDay()).toBe(5); // الجمعة

    expect(formatIsoDate(ranges.this_month.start)).toBe("2026-11-01");
    expect(formatIsoDate(ranges.this_month.end)).toBe("2026-11-30");
  });

  it("computes past presets including year rollover", () => {
    const ranges = getPresetRanges(refNow);
    expect(formatIsoDate(ranges.yesterday.start)).toBe("2026-11-13");
    expect(formatIsoDate(ranges.last_week.start)).toBe("2026-11-07");
    expect(formatIsoDate(ranges.last_week.end)).toBe("2026-11-13");
    expect(formatIsoDate(ranges.last_7_days.start)).toBe("2026-11-08");
    expect(formatIsoDate(ranges.last_7_days.end)).toBe("2026-11-14");
    expect(formatIsoDate(ranges.last_30_days.start)).toBe("2026-10-16");
    expect(formatIsoDate(ranges.last_30_days.end)).toBe("2026-11-14");

    // تراجع من يناير إلى ديسمبر
    const jan2 = new Date(2026, 0, 2, 10, 0, 0);
    const janRanges = getPresetRanges(jan2);
    expect(formatIsoDate(janRanges.last_month.start)).toBe("2025-12-01");
    expect(formatIsoDate(janRanges.last_month.end)).toBe("2025-12-31");
    expect(formatIsoDate(janRanges.last_week.start)).toBe("2025-12-20");
    expect(formatIsoDate(janRanges.last_week.end)).toBe("2025-12-26");
  });

  it("computes future presets (غدًا، الأسبوع القادم، الشهر القادم، الـ 7/30 يومًا القادمة)", () => {
    const ranges = getPresetRanges(refNow);
    expect(formatIsoDate(ranges.tomorrow.start)).toBe("2026-11-15");
    expect(formatIsoDate(ranges.tomorrow.end)).toBe("2026-11-15");

    // الأسبوع القادم: السبت 21 نوفمبر إلى الجمعة 27 نوفمبر
    expect(formatIsoDate(ranges.next_week.start)).toBe("2026-11-21");
    expect(formatIsoDate(ranges.next_week.end)).toBe("2026-11-27");
    expect(ranges.next_week.start.getDay()).toBe(6);
    expect(ranges.next_week.end.getDay()).toBe(5);

    // الشهر القادم: ديسمبر 2026
    expect(formatIsoDate(ranges.next_month.start)).toBe("2026-12-01");
    expect(formatIsoDate(ranges.next_month.end)).toBe("2026-12-31");

    // الـ 7 أيام والـ 30 يومًا القادمة
    expect(formatIsoDate(ranges.next_7_days.start)).toBe("2026-11-14");
    expect(formatIsoDate(ranges.next_7_days.end)).toBe("2026-11-21");
    expect(formatIsoDate(ranges.next_30_days.start)).toBe("2026-11-14");
    expect(formatIsoDate(ranges.next_30_days.end)).toBe("2026-12-14");
  });

  it("handles December -> January rollover and leap-year February for الشهر القادم", () => {
    const dec31 = new Date(2026, 11, 31, 22, 0, 0);
    const decRanges = getPresetRanges(dec31);
    expect(formatIsoDate(decRanges.tomorrow.start)).toBe("2027-01-01");
    expect(formatIsoDate(decRanges.next_month.start)).toBe("2027-01-01");
    expect(formatIsoDate(decRanges.next_month.end)).toBe("2027-01-31");

    // يناير 2024 (سنة كبيسة) -> فبراير 2024 ينتهي في 29
    const jan2024 = new Date(2024, 0, 31, 12, 0, 0);
    const leapRanges = getPresetRanges(jan2024);
    expect(formatIsoDate(leapRanges.next_month.start)).toBe("2024-02-01");
    expect(formatIsoDate(leapRanges.next_month.end)).toBe("2024-02-29");
  });
});

describe("Whole-month selection & leap years", () => {
  it("selects February in non-leap and leap years", () => {
    expect(formatIsoDate(getMonthRange(2025, 1).end)).toBe("2025-02-28");
    expect(formatIsoDate(getMonthRange(2024, 1).end)).toBe("2024-02-29");
    expect(formatIsoDate(getMonthRange(1900, 1).end)).toBe("1900-02-28");
    expect(formatIsoDate(getMonthRange(2000, 1).end)).toBe("2000-02-29");
  });

  it("computes full, partial, and none month highlight states", () => {
    const novFull = getMonthRange(2026, 10);
    expect(getMonthHighlightState(2026, 10, novFull)).toBe("full");
    expect(getMonthHighlightState(2026, 9, novFull)).toBe("none");

    const spanning = {
      start: new Date(2026, 9, 20),
      end: new Date(2026, 11, 5),
    };
    expect(getMonthHighlightState(2026, 9, spanning)).toBe("partial");
    expect(getMonthHighlightState(2026, 10, spanning)).toBe("partial");
    expect(getMonthHighlightState(2026, 11, spanning)).toBe("partial");
  });

  it("disables months outside minDate/maxDate", () => {
    const min = new Date(2026, 2, 10);
    const max = new Date(2026, 8, 5);
    expect(isMonthDisabled(2026, 1, min, max)).toBe(true);
    expect(isMonthDisabled(2026, 2, min, max)).toBe(false);
    expect(isMonthDisabled(2026, 8, min, max)).toBe(false);
    expect(isMonthDisabled(2026, 9, min, max)).toBe(true);
  });
});

describe("Manual range selection & DD/MM/YYYY input parsing", () => {
  it("handles first click, second click, reversed click swap, and third click reset", () => {
    let state: ManualSelectionState = { start: null, end: null, awaitingEnd: false };

    state = applyManualDayClick(state, new Date(2026, 10, 14));
    expect(state.awaitingEnd).toBe(true);

    state = applyManualDayClick(state, new Date(2026, 10, 8));
    expect(state.awaitingEnd).toBe(false);
    expect(formatIsoDate(state.start!)).toBe("2026-11-08");
    expect(formatIsoDate(state.end!)).toBe("2026-11-14");

    state = applyManualDayClick(state, new Date(2026, 10, 20));
    expect(state.awaitingEnd).toBe(true);
  });

  it("parses and formats DD/MM/YYYY and Arabic preset/range labels", () => {
    const d = parseInputDate("29/02/2024");
    expect(d).not.toBeNull();
    expect(formatInputDate(d!)).toBe("29/02/2024");

    expect(parseInputDate("29/02/2025")).toBeNull();
    expect(parseInputDate("01/13/2026")).toBeNull();
    expect(parseInputDate("2026-11-14")).toBeNull();

    const refNow = new Date(2026, 10, 14);
    expect(
      formatDisplayRange(new Date(2026, 10, 21), new Date(2026, 10, 27), DEFAULT_DATE_RANGE_PRESETS, refNow)
    ).toBe("الأسبوع القادم");
    expect(
      formatDisplayRange(new Date(2026, 10, 15), new Date(2026, 10, 21), DEFAULT_DATE_RANGE_PRESETS, refNow)
    ).toBe("15/11/2026 - 21/11/2026");

    expect(formatRangeLabelFromIso("2026-11-15", "2026-11-21", refNow)).toBe("15/11/2026 - 21/11/2026");
    expect(parseIsoDate("2026-11-14")?.getDate()).toBe(14);
  });

  it("builds a 42-cell Saturday-first calendar grid", () => {
    const cells = getCalendarDays(2026, 10); // Nov 1, 2026 is Sunday -> Saturday Oct 31 is cell 0
    expect(cells).toHaveLength(42);
    expect(cells[0].date.getDay()).toBe(6); // السبت
    expect(cells[1].isCurrentMonth).toBe(true);
  });
});

describe("Server sheetService applyFilters with future dueDate ranges", () => {
  it("filters future tasks inclusively and recomputes totals", () => {
    const mockSheet: SheetResult = {
      scope: "full",
      access: { level: "manage", canManage: true, canEditContent: true },
      plan: { id: "p1", name: "Plan", status: "active", department: { id: "d1", name: "Ops" } },
      totals: { budget: 350, rows: 3, goals: 1 },
      rows: [
        {
          rowId: "t1",
          planId: "p1",
          planName: "Plan",
          taskId: "t1",
          goalId: "g1",
          isGroupStart: true,
          groupSize: 3,
          groupIndex: 0,
          departmentId: "d1",
          departmentName: "Ops",
          referenceType: null,
          referenceDetail: null,
          sourceRun: null,
          goalTitle: "Goal 1",
          goalProgress: 0,
          meansTitle: "Past task",
          weight: 30,
          assignee: null,
          assigneeName: null,
          follower: null,
          followerName: null,
          importance: "normal",
          status: "completed",
          progress: 100,
          need: null,
          party: null,
          dueDate: "2026-11-10T10:00:00.000",
          budget: 100,
          canEdit: true,
        },
        {
          rowId: "t2",
          planId: "p1",
          planName: "Plan",
          taskId: "t2",
          goalId: "g1",
          isGroupStart: false,
          groupSize: 3,
          groupIndex: 0,
          departmentId: "d1",
          departmentName: "Ops",
          referenceType: null,
          referenceDetail: null,
          sourceRun: null,
          goalTitle: "Goal 1",
          goalProgress: 0,
          meansTitle: "Next week task",
          weight: 70,
          assignee: null,
          assigneeName: null,
          follower: null,
          followerName: null,
          importance: "high",
          status: "not_started",
          progress: 0,
          need: null,
          party: null,
          dueDate: "2026-11-25T14:00:00.000",
          budget: 250,
          canEdit: true,
        },
      ],
    };

    const nextWeekFiltered = applyFilters(mockSheet, { start: "2026-11-21", end: "2026-11-27" });
    expect(nextWeekFiltered.rows).toHaveLength(1);
    expect(nextWeekFiltered.rows[0].rowId).toBe("t2");
    expect(nextWeekFiltered.totals).toEqual({ budget: 250, rows: 1, goals: 1 });
  });
});
