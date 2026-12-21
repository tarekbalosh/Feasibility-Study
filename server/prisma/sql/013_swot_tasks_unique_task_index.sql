-- منع تكرار رقم المهمة (task_index) داخل نفس الهدف (goal_id)
-- 1) تصحيح أي أرقام مكررة قائمة بشكل حتمي حسب الترتيب الحالي ثم تاريخ الإنشاء
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY goal_id
      ORDER BY task_index ASC, created_at ASC, id ASC
    ) AS new_task_index
  FROM swot_tasks
),
goals_with_dupes AS (
  SELECT goal_id
  FROM swot_tasks
  GROUP BY goal_id, task_index
  HAVING COUNT(*) > 1
)
UPDATE swot_tasks st
SET task_index = r.new_task_index
FROM ranked r
WHERE st.id = r.id
  AND st.goal_id IN (SELECT goal_id FROM goals_with_dupes)
  AND st.task_index <> r.new_task_index;

-- 2) قيد تفرد على مستوى قاعدة البيانات لمنع التكرار حتى عند الإضافة المتزامنة
CREATE UNIQUE INDEX IF NOT EXISTS swot_tasks_goal_id_task_index_key
  ON swot_tasks (goal_id, task_index);
