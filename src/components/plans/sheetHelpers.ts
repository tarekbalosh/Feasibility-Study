// ——————————————————————————————————————————————
// أدوات مساعدة مشتركة للجدول المسطّح للخطط التشغيلية
// ——————————————————————————————————————————————

export const GROUP_BG = ['#f3f9d2', '#dff3e4', '#dbeefb', '#fde9d6', '#eee1f7', '#fce6e6'];
export const GROUP_ACCENTS = ['#059669', '#0284c7', '#d97706', '#7c3aed', '#db2777', '#0d9488'];
export const ROW_BATCH_SIZE = 50;

export interface FlatSheetSummary {
  totalGoals: number;
  totalTasks: number;
  overdueTasks: number;
  avgProgress: number;
  totalBudget: number;
}

export type NormalizedSheetRow<T extends Record<string, any> = Record<string, any>> = T & {
  isGroupStart: boolean;
  groupSize: number;
  groupIndex: number;
};

/**
 * يعيد احتساب حدود كل هدف متجاور (isGroupStart / groupSize / groupIndex)
 * مع الحفاظ على ترتيب الصفوف القادم من الخادم: الخطة ← رقم الهدف ← المهام.
 */
export function normalizeGoalGroups<T extends Record<string, any>>(
  rows: T[]
): NormalizedSheetRow<T>[] {
  if (!rows || rows.length === 0) return [];
  const result: NormalizedSheetRow<T>[] = rows.map((r) => ({
    ...r,
    isGroupStart: false,
    groupSize: 1,
    groupIndex: 0,
  }));
  let i = 0;
  let groupIdx = 0;

  while (i < result.length) {
    const current = result[i];
    const hasGoal = Boolean(current.goalId);
    const key = hasGoal ? `${current.planId ?? ''}:${current.goalId}` : `orphan:${current.rowId ?? i}`;
    let j = i + 1;

    if (hasGoal) {
      while (
        j < result.length &&
        result[j].goalId &&
        `${result[j].planId ?? ''}:${result[j].goalId}` === key
      ) {
        j++;
      }
    }

    const size = j - i;
    for (let k = i; k < j; k++) {
      result[k].isGroupStart = k === i;
      result[k].groupSize = size;
      result[k].groupIndex = groupIdx;
    }

    groupIdx++;
    i = j;
  }

  return result;
}

/**
 * يقتطع الصفوف حتى حد معيّن دون كسر دمج الخلايا الرأسي (rowSpan) لأي هدف.
 */
export function sliceRowsByGoalBoundary<T extends { isGroupStart?: boolean }>(
  rows: T[],
  limit: number
): T[] {
  if (rows.length <= limit) return rows;
  let end = limit;
  while (end < rows.length && !rows[end].isGroupStart) {
    end++;
  }
  return rows.slice(0, end);
}

/**
 * يحسب ملخص الأهداف والمهام ومتوسط الإنجاز والموازنة من كامل البيانات المصفّاة.
 */
export function computeRowsSummary(rows: any[]): FlatSheetSummary {
  const seenGoals = new Set<string>();
  const goalProgressList: number[] = [];
  let totalTasks = 0;
  let overdueTasks = 0;
  let totalBudget = 0;

  for (const r of rows) {
    if (r.goalId) {
      const gk = `${r.planId ?? ''}:${r.goalId}`;
      if (!seenGoals.has(gk)) {
        seenGoals.add(gk);
        goalProgressList.push(Number(r.goalProgress || 0));
      }
    }
    if (r.taskId) {
      totalTasks += 1;
      if (r.status === 'overdue') overdueTasks += 1;
      totalBudget += Number(r.budget || 0);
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

/**
 * ينظّف نص تفصيل المرجع بحيث لا تظهر عبارة «بدون مرجع» أبداً.
 */
export function cleanReferenceDetail(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'بدون مرجع' || trimmed === '—') return '';
  return trimmed;
}
