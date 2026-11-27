-- Add source_type and tool_slug to plan_goals and swot_custom_goals
-- Backfill all existing goals with source_type = 'tool' and appropriate tool_slug without losing any data

ALTER TABLE "plan_goals"
  ADD COLUMN IF NOT EXISTS "source_type" TEXT NOT NULL DEFAULT 'tool',
  ADD COLUMN IF NOT EXISTS "tool_slug" TEXT;

ALTER TABLE "swot_custom_goals"
  ADD COLUMN IF NOT EXISTS "source_type" TEXT NOT NULL DEFAULT 'tool',
  ADD COLUMN IF NOT EXISTS "tool_slug" TEXT DEFAULT 'swot',
  ADD COLUMN IF NOT EXISTS "reference_detail" TEXT;

-- 1) Backfill plan_goals from linked tool_runs (if source_run_id is present)
UPDATE "plan_goals" pg
SET
  "source_type" = 'tool',
  "tool_slug" = COALESCE(tr."tool_slug", 'swot'),
  "reference_type" = COALESCE(pg."reference_type", tr."tool_slug", 'swot')
FROM "tool_runs" tr
WHERE pg."source_run_id" = tr."id"
  AND (pg."tool_slug" IS NULL OR pg."source_type" IS NULL);

-- 2) Backfill remaining existing plan_goals without source_run_id
-- Existing goals from tools get source_type = 'tool' and tool_slug = 'swot' (or preserve kpi/management if explicitly set)
UPDATE "plan_goals"
SET
  "source_type" = CASE
    WHEN "reference_type" = 'kpi' AND "source_run_id" IS NULL THEN 'kpi'
    WHEN "reference_type" IN ('management', 'need') AND "source_run_id" IS NULL THEN 'management'
    ELSE 'tool'
  END,
  "tool_slug" = CASE
    WHEN "reference_type" IN ('kpi', 'management', 'need') AND "source_run_id" IS NULL THEN NULL
    WHEN "reference_type" IN ('swot', 'pest', 'porter', 'feasibility-study') THEN "reference_type"
    ELSE COALESCE("tool_slug", 'swot')
  END
WHERE "tool_slug" IS NULL;

-- 3) Backfill swot_custom_goals with source_type = 'tool' and tool_slug = 'swot'
UPDATE "swot_custom_goals" scg
SET
  "source_type" = COALESCE(scg."source_type", 'tool'),
  "tool_slug" = COALESCE(scg."tool_slug", tr."tool_slug", 'swot')
FROM "tool_runs" tr
WHERE scg."swot_analysis_id" = tr."id"
  AND (scg."tool_slug" IS NULL OR scg."source_type" IS NULL);

UPDATE "swot_custom_goals"
SET
  "source_type" = 'tool',
  "tool_slug" = 'swot'
WHERE "tool_slug" IS NULL;

CREATE INDEX IF NOT EXISTS "plan_goals_source_type_tool_slug_idx" ON "plan_goals"("source_type", "tool_slug");
