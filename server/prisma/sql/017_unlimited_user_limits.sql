-- جعل حدود الاستخدام غير محدودة (-1) افتراضياً ولكل المستخدمين الحاليين
ALTER TABLE "user_limits"
  ALTER COLUMN "generations_limit" SET DEFAULT -1;

UPDATE "user_limits"
  SET "generations_limit" = -1;
