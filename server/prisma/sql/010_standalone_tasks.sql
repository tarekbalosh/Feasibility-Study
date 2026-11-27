-- 010_standalone_tasks.sql
-- المهام المستقلة: مهمة غير مرتبطة بهدف (goal_id = NULL) ولا بخطة (plan_id = NULL).
-- هجرة آمنة: لا تحذف ولا تعدّل أي مهمة قائمة (كل المهام الحالية تبقى مرتبطة بأهدافها/خططها).
-- قابلة لإعادة التشغيل (idempotent).

BEGIN;

-- 1) عمود نطاق الملكية للمهام التي بلا خطة
ALTER TABLE "plan_tasks" ADD COLUMN IF NOT EXISTS "workspace_id" TEXT;

-- 2) تعبئة workspace_id للمهام الحالية من خططها (لا تغيّر أي عمود آخر)
UPDATE "plan_tasks" pt
SET "workspace_id" = p."workspace_id"
FROM "plans" p
WHERE pt."plan_id" = p."id" AND pt."workspace_id" IS NULL;

-- 3) السماح بقيمة null في plan_id (goal_id يقبل null أصلاً)
ALTER TABLE "plan_tasks" ALTER COLUMN "plan_id" DROP NOT NULL;

-- 4) مفتاح أجنبي + فهرس
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plan_tasks_workspace_id_fkey'
  ) THEN
    ALTER TABLE "plan_tasks"
      ADD CONSTRAINT "plan_tasks_workspace_id_fkey"
      FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  -- لا يجوز وجود مهمة بلا خطة وبلا مساحة عمل
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plan_tasks_plan_or_workspace_chk'
  ) THEN
    ALTER TABLE "plan_tasks"
      ADD CONSTRAINT "plan_tasks_plan_or_workspace_chk"
      CHECK ("plan_id" IS NOT NULL OR "workspace_id" IS NOT NULL);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "plan_tasks_workspace_id_goal_id_idx" ON "plan_tasks" ("workspace_id", "goal_id");

COMMIT;
