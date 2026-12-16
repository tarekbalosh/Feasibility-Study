import http from "http";
import app from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { logger } from "./utils/logger";
import { initSocketServer } from "./socket/chatSocket";
import { assertProductionConfig } from "./config/validateConfig";

async function ensureGoalSourceSchema() {
  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "plan_goals"
        ADD COLUMN IF NOT EXISTS "source_type" TEXT NOT NULL DEFAULT 'tool',
        ADD COLUMN IF NOT EXISTS "tool_slug" TEXT,
        ADD COLUMN IF NOT EXISTS "department_id" TEXT,
        ADD COLUMN IF NOT EXISTS "start_date" TIMESTAMP(3);
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "swot_custom_goals"
        ADD COLUMN IF NOT EXISTS "source_type" TEXT NOT NULL DEFAULT 'tool',
        ADD COLUMN IF NOT EXISTS "tool_slug" TEXT DEFAULT 'swot',
        ADD COLUMN IF NOT EXISTS "reference_detail" TEXT,
        ADD COLUMN IF NOT EXISTS "department_id" TEXT;
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "plan_goals" pg
      SET
        "source_type" = 'tool',
        "tool_slug" = COALESCE(tr."tool_slug", 'swot'),
        "reference_type" = COALESCE(pg."reference_type", tr."tool_slug", 'swot')
      FROM "tool_runs" tr
      WHERE pg."source_run_id" = tr."id"
        AND pg."tool_slug" IS NULL;
    `);
    await prisma.$executeRawUnsafe(`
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
      WHERE "tool_slug" IS NULL AND "source_type" = 'tool';
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "swot_custom_goals"
      SET
        "source_type" = COALESCE("source_type", 'tool'),
        "tool_slug" = CASE WHEN COALESCE("source_type", 'tool') = 'tool' THEN COALESCE("tool_slug", 'swot') ELSE NULL END
      WHERE "tool_slug" IS NULL AND COALESCE("source_type", 'tool') = 'tool';
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "plan_goals" pg
      SET "department_id" = d."id"
      FROM "plans" p
      JOIN "departments" d ON d."workspace_id" = p."workspace_id"
      WHERE pg."plan_id" = p."id"
        AND pg."department_id" IS NULL
        AND LOWER(COALESCE(pg."source_type", '')) = 'management'
        AND pg."reference_detail" IS NOT NULL
        AND LOWER(TRIM(pg."reference_detail")) = LOWER(TRIM(d."name"));
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "plan_goals" pg
      SET "department_id" = p."department_id"
      FROM "plans" p
      WHERE pg."plan_id" = p."id"
        AND pg."department_id" IS NULL
        AND p."department_id" IS NOT NULL;
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "plan_goals" pg
      SET "reference_detail" = d."name"
      FROM "departments" d
      WHERE pg."department_id" = d."id"
        AND LOWER(COALESCE(pg."source_type", '')) = 'management'
        AND (pg."reference_detail" IS NULL OR TRIM(pg."reference_detail") = '');
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "swot_custom_goals" scg
      SET "department_id" = d."id"
      FROM "tool_runs" tr
      JOIN "departments" d ON d."workspace_id" = tr."workspace_id"
      WHERE scg."swot_analysis_id" = tr."id"
        AND scg."department_id" IS NULL
        AND LOWER(COALESCE(scg."source_type", '')) = 'management'
        AND scg."reference_detail" IS NOT NULL
        AND LOWER(TRIM(scg."reference_detail")) = LOWER(TRIM(d."name"));
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "swot_custom_goals" scg
      SET "department_id" = tr."department_id"
      FROM "tool_runs" tr
      WHERE scg."swot_analysis_id" = tr."id"
        AND scg."department_id" IS NULL
        AND tr."department_id" IS NOT NULL;
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "swot_custom_goals" scg
      SET "reference_detail" = d."name"
      FROM "departments" d
      WHERE scg."department_id" = d."id"
        AND LOWER(COALESCE(scg."source_type", '')) = 'management'
        AND (scg."reference_detail" IS NULL OR TRIM(scg."reference_detail") = '');
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "plan_goals_department_id_idx" ON "plan_goals"("department_id");
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "swot_custom_goals_department_id_idx" ON "swot_custom_goals"("department_id");
    `);
  } catch (err) {
    logger.warn("⚠️ Goal source schema migration check skipped or already up to date:", err);
  }
}

async function ensureStandaloneTasksSchema() {
  try {
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "plan_tasks" ADD COLUMN IF NOT EXISTS "workspace_id" TEXT;
    `);
    await prisma.$executeRawUnsafe(`
      UPDATE "plan_tasks" pt
      SET "workspace_id" = p."workspace_id"
      FROM "plans" p
      WHERE pt."plan_id" = p."id" AND pt."workspace_id" IS NULL;
    `);
    await prisma.$executeRawUnsafe(`
      ALTER TABLE "plan_tasks" ALTER COLUMN "plan_id" DROP NOT NULL;
    `);
    await prisma.$executeRawUnsafe(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'plan_tasks_workspace_id_fkey'
        ) THEN
          ALTER TABLE "plan_tasks"
            ADD CONSTRAINT "plan_tasks_workspace_id_fkey"
            FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
        END IF;

        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'plan_tasks_plan_or_workspace_chk'
        ) THEN
          ALTER TABLE "plan_tasks"
            ADD CONSTRAINT "plan_tasks_plan_or_workspace_chk"
            CHECK ("plan_id" IS NOT NULL OR "workspace_id" IS NOT NULL);
        END IF;
      END $$;
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "plan_tasks_workspace_id_goal_id_idx"
      ON "plan_tasks" ("workspace_id", "goal_id");
    `);
  } catch (err) {
    logger.warn("⚠️ Standalone tasks schema migration check skipped or already up to date:", err);
  }
}

async function ensurePerformanceIndexes() {
  const statements = [
    `CREATE INDEX IF NOT EXISTS "plan_tasks_status_idx" ON "plan_tasks" ("status")`,
    `CREATE INDEX IF NOT EXISTS "plan_tasks_due_date_idx" ON "plan_tasks" ("due_date")`,
    `CREATE INDEX IF NOT EXISTS "plan_tasks_assignee_status_idx" ON "plan_tasks" ("assignee_member_id", "status")`,
    `CREATE INDEX IF NOT EXISTS "plan_tasks_plan_assignee_status_idx" ON "plan_tasks" ("plan_id", "assignee_member_id", "status")`,
    `CREATE INDEX IF NOT EXISTS "swot_tasks_goal_status_idx" ON "swot_tasks" ("goal_id", "status")`,
    `CREATE INDEX IF NOT EXISTS "swot_tasks_status_idx" ON "swot_tasks" ("status")`,
    `CREATE INDEX IF NOT EXISTS "swot_tasks_due_date_idx" ON "swot_tasks" ("due_date")`,
    `CREATE INDEX IF NOT EXISTS "swot_tasks_assignee_idx" ON "swot_tasks" ("assignee")`,
    `CREATE INDEX IF NOT EXISTS "plans_workspace_id_idx" ON "plans" ("workspace_id")`,
    `CREATE INDEX IF NOT EXISTS "plan_goals_plan_id_idx" ON "plan_goals" ("plan_id")`,
    `CREATE INDEX IF NOT EXISTS "tool_runs_workspace_plan_idx" ON "tool_runs" ("workspace_id", "plan_id")`,
  ];
  try {
    await Promise.all(statements.map((sql) => prisma.$executeRawUnsafe(sql)));
  } catch (err) {
    logger.warn("⚠️ Performance indexes check skipped:", err);
  }
}

async function main() {
  // يرفض التشغيل في الإنتاج عند نقص/ضعف الإعدادات الأمنية (قبل أي اتصال بقاعدة البيانات)
  try {
    assertProductionConfig();
  } catch (error) {
    logger.error(String((error as Error).message));
    process.exit(1);
  }

  try {
    // Test database connection
    await prisma.$connect();
    logger.info("✅ Connected to PostgreSQL database");
    await ensureGoalSourceSchema();
    await ensureStandaloneTasksSchema();
    await ensurePerformanceIndexes();

    // Create HTTP Server & initialize Socket.IO
    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    // Start server
    httpServer.listen(env.PORT, () => {
      logger.info(`🚀 Server with Socket.IO is running on port ${env.PORT}`);
      logger.info(`📌 Environment: ${env.NODE_ENV}`);
      logger.info(`🔗 CORS Origin: ${env.CORS_ORIGIN}`);
    });
  } catch (error) {
    logger.error("❌ Failed to start server:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

// Graceful shutdown
process.on("SIGINT", async () => {
  logger.info("🛑 SIGINT received. Shutting down gracefully...");
  await prisma.$disconnect();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  logger.info("🛑 SIGTERM received. Shutting down gracefully...");
  await prisma.$disconnect();
  process.exit(0);
});

main();
