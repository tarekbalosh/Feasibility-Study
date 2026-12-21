import type { Prisma } from "@prisma/client";

/**
 * خيارات معاملة الترقيم التسلسلي: تمنح وقت انتظار كافياً عند وصول عدة
 * طلبات متزامنة على نفس الهدف (القيمة الافتراضية 5 ثوانٍ قد تنتهي مع
 * تأخر الشبكة وانتظار القفل الصفّي).
 */
export const SWOT_TASK_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 25_000,
} as const;

/**
 * يقفل صف الهدف الأب داخل معاملة نشطة (transaction) لتسلسل عمليات
 * إنشاء وتكرار وحذف المهام تحت نفس الهدف ومنع سباق الترقيم حتى لو كان
 * الهدف لا يحتوي على أي مهام بعد.
 */
export async function lockSwotGoalRow(
  tx: Prisma.TransactionClient,
  goalId: string
): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM swot_custom_goals WHERE id = ${goalId} FOR UPDATE
  `;
  return rows.length > 0;
}

/**
 * يقفل صف الهدف ثم يحسب الرقم التسلسلي التالي في استعلام مستقل؛
 * فصل الاستعلامَين ضروري في PostgreSQL (READ COMMITTED) حتى يأخذ
 * حساب MAX(task_index) لقطة (snapshot) جديدة بعد تحرير القفل، لا لقطة
 * قديمة كما يحدث داخل CTE واحد مع FOR UPDATE.
 */
export async function lockGoalAndGetNextTaskIndex(
  tx: Prisma.TransactionClient,
  goalId: string
): Promise<number | null> {
  const locked = await lockSwotGoalRow(tx, goalId);
  if (!locked) return null;

  const rows = await tx.$queryRaw<{ next_index: number }[]>`
    SELECT (COALESCE(MAX(task_index), 0) + 1)::int AS next_index
    FROM swot_tasks
    WHERE goal_id = ${goalId}
  `;
  return rows[0]?.next_index ?? 1;
}
