-- 008_tasks_goals_indexes.sql
-- فهارس الأداء لصفحتي إدارة المهام وإدارة الأهداف وتبويب «مهامي»

CREATE INDEX IF NOT EXISTS "plan_tasks_status_idx" ON "plan_tasks" ("status");
CREATE INDEX IF NOT EXISTS "plan_tasks_due_date_idx" ON "plan_tasks" ("due_date");
CREATE INDEX IF NOT EXISTS "plan_tasks_assignee_status_idx" ON "plan_tasks" ("assignee_member_id", "status");
CREATE INDEX IF NOT EXISTS "plan_tasks_plan_assignee_status_idx" ON "plan_tasks" ("plan_id", "assignee_member_id", "status");

CREATE INDEX IF NOT EXISTS "swot_tasks_goal_status_idx" ON "swot_tasks" ("goal_id", "status");
CREATE INDEX IF NOT EXISTS "swot_tasks_status_idx" ON "swot_tasks" ("status");
CREATE INDEX IF NOT EXISTS "swot_tasks_due_date_idx" ON "swot_tasks" ("due_date");
CREATE INDEX IF NOT EXISTS "swot_tasks_assignee_idx" ON "swot_tasks" ("assignee");

CREATE INDEX IF NOT EXISTS "plans_workspace_id_idx" ON "plans" ("workspace_id");
CREATE INDEX IF NOT EXISTS "plan_goals_plan_id_idx" ON "plan_goals" ("plan_id");
CREATE INDEX IF NOT EXISTS "tool_runs_workspace_plan_idx" ON "tool_runs" ("workspace_id", "plan_id");
