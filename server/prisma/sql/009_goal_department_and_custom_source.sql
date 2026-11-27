-- Unify goal department storage (department_id) + start_date + custom source support
-- Preserves all existing goals, departments, and reference details with zero data loss.

ALTER TABLE "plan_goals"
  ADD COLUMN IF NOT EXISTS "department_id" TEXT,
  ADD COLUMN IF NOT EXISTS "start_date" TIMESTAMP(3);

ALTER TABLE "swot_custom_goals"
  ADD COLUMN IF NOT EXISTS "department_id" TEXT;

-- Add foreign keys safely if not present
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'plan_goals_department_id_fkey'
  ) THEN
    ALTER TABLE "plan_goals"
      ADD CONSTRAINT "plan_goals_department_id_fkey"
      FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'swot_custom_goals_department_id_fkey'
  ) THEN
    ALTER TABLE "swot_custom_goals"
      ADD CONSTRAINT "swot_custom_goals_department_id_fkey"
      FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 1) Backfill plan_goals.department_id:
--    a) For management goals whose reference_detail matches a department name in the same workspace
UPDATE "plan_goals" pg
SET "department_id" = d."id"
FROM "plans" p
JOIN "departments" d ON d."workspace_id" = p."workspace_id"
WHERE pg."plan_id" = p."id"
  AND pg."department_id" IS NULL
  AND LOWER(COALESCE(pg."source_type", '')) = 'management'
  AND pg."reference_detail" IS NOT NULL
  AND LOWER(TRIM(pg."reference_detail")) = LOWER(TRIM(d."name"));

--    b) For remaining existing plan_goals, inherit the parent plan's department_id
UPDATE "plan_goals" pg
SET "department_id" = p."department_id"
FROM "plans" p
WHERE pg."plan_id" = p."id"
  AND pg."department_id" IS NULL
  AND p."department_id" IS NOT NULL;

--    c) Ensure management goals always have reference_detail derived from department name if empty
UPDATE "plan_goals" pg
SET "reference_detail" = d."name"
FROM "departments" d
WHERE pg."department_id" = d."id"
  AND LOWER(COALESCE(pg."source_type", '')) = 'management'
  AND (pg."reference_detail" IS NULL OR TRIM(pg."reference_detail") = '');

-- 2) Backfill swot_custom_goals.department_id:
--    a) For management goals matching a department name in the same workspace
UPDATE "swot_custom_goals" scg
SET "department_id" = d."id"
FROM "tool_runs" tr
JOIN "departments" d ON d."workspace_id" = tr."workspace_id"
WHERE scg."swot_analysis_id" = tr."id"
  AND scg."department_id" IS NULL
  AND LOWER(COALESCE(scg."source_type", '')) = 'management'
  AND scg."reference_detail" IS NOT NULL
  AND LOWER(TRIM(scg."reference_detail")) = LOWER(TRIM(d."name"));

--    b) For remaining swot_custom_goals, inherit tool_run.department_id
UPDATE "swot_custom_goals" scg
SET "department_id" = tr."department_id"
FROM "tool_runs" tr
WHERE scg."swot_analysis_id" = tr."id"
  AND scg."department_id" IS NULL
  AND tr."department_id" IS NOT NULL;

--    c) Ensure management swot_custom_goals have reference_detail derived from department name if empty
UPDATE "swot_custom_goals" scg
SET "reference_detail" = d."name"
FROM "departments" d
WHERE scg."department_id" = d."id"
  AND LOWER(COALESCE(scg."source_type", '')) = 'management'
  AND (scg."reference_detail" IS NULL OR TRIM(scg."reference_detail") = '');

-- Indexes for fast filtering & custom source lookups
CREATE INDEX IF NOT EXISTS "plan_goals_department_id_idx" ON "plan_goals"("department_id");
CREATE INDEX IF NOT EXISTS "swot_custom_goals_department_id_idx" ON "swot_custom_goals"("department_id");
CREATE INDEX IF NOT EXISTS "plan_goals_source_type_ref_detail_idx" ON "plan_goals"("source_type", "reference_detail");
