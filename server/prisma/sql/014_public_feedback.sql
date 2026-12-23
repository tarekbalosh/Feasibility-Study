-- السماح بحفظ ملاحظات الزوار غير المسجّلين (نافذة نية المغادرة والدعوة الخفيفة على الجوال)
ALTER TABLE platform_feedbacks ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE platform_feedbacks ALTER COLUMN rating DROP NOT NULL;

ALTER TABLE platform_feedbacks
  DROP CONSTRAINT IF EXISTS platform_feedbacks_user_id_fkey;

ALTER TABLE platform_feedbacks
  ADD CONSTRAINT platform_feedbacks_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
