-- Make optional task fields nullable (weight, follower, cost/budget, currency)
ALTER TABLE "plan_tasks"
  ALTER COLUMN "weight" DROP NOT NULL,
  ALTER COLUMN "weight" DROP DEFAULT,
  ALTER COLUMN "cost" DROP NOT NULL,
  ALTER COLUMN "cost" DROP DEFAULT;

ALTER TABLE "swot_tasks"
  ALTER COLUMN "follower" DROP NOT NULL,
  ALTER COLUMN "weight" DROP NOT NULL,
  ALTER COLUMN "cost" DROP NOT NULL,
  ALTER COLUMN "cost" DROP DEFAULT,
  ALTER COLUMN "currency" DROP NOT NULL,
  ALTER COLUMN "currency" DROP DEFAULT;
