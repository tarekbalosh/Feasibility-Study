import crypto from "crypto";
import type { PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "../config/prisma";

/**
 * سكربت إبطال كلمات المرور القديمة (bcrypt) وتصفير رموز الاستعادة والتوثيق.
 *
 * الاستخدام (من داخل مجلد server/):
 *   - معاينة فقط (الافتراضي — لا يعدّل شيئاً، يعرض الأعداد فقط):
 *       node dist/src/scripts/invalidateLegacyPasswords.js
 *     أو:
 *       npx ts-node -r dotenv/config src/scripts/invalidateLegacyPasswords.ts
 *
 *   - التنفيذ الفعلي (بعد النسخة الاحتياطية ومراجعة أعداد المعاينة):
 *       node dist/src/scripts/invalidateLegacyPasswords.js --execute
 *     أو:
 *       npx ts-node -r dotenv/config src/scripts/invalidateLegacyPasswords.ts --execute
 */

export interface InvalidationSummary {
  mode: "dry-run" | "execute";
  bcryptTotal: number;
  bcryptUnverified: number;
  bcryptVerified: number;
  withResetOrVerificationTokens: number;
  updatedPasswords: number;
  clearedTokens: number;
}

const BCRYPT_FILTER = {
  passwordHash: { startsWith: "$2" },
};

const LEGACY_TOKENS_FILTER = {
  OR: [
    { resetToken: { not: null } },
    { resetTokenExpiry: { not: null } },
    { verificationToken: { not: null } },
    { verificationTokenExpiry: { not: null } },
  ],
};

export async function runInvalidateLegacyPasswords(
  client: Pick<PrismaClient, "user" | "$transaction">,
  options: { execute?: boolean } = {}
): Promise<InvalidationSummary> {
  const execute = Boolean(options.execute);

  const [bcryptUnverified, bcryptVerified, withResetOrVerificationTokens] =
    await Promise.all([
      client.user.count({ where: { ...BCRYPT_FILTER, isVerified: false } }),
      client.user.count({ where: { ...BCRYPT_FILTER, isVerified: true } }),
      client.user.count({ where: LEGACY_TOKENS_FILTER }),
    ]);

  const bcryptTotal = bcryptUnverified + bcryptVerified;

  if (!execute) {
    return {
      mode: "dry-run",
      bcryptTotal,
      bcryptUnverified,
      bcryptVerified,
      withResetOrVerificationTokens,
      updatedPasswords: 0,
      clearedTokens: 0,
    };
  }

  const bcryptUsers = await client.user.findMany({
    where: BCRYPT_FILTER,
    select: { id: true },
  });

  const BATCH_SIZE = 100;
  let updatedPasswords = 0;

  for (let i = 0; i < bcryptUsers.length; i += BATCH_SIZE) {
    const batch = bcryptUsers.slice(i, i + BATCH_SIZE);
    await client.$transaction(
      batch.map((u) =>
        client.user.update({
          where: { id: u.id },
          data: {
            // قيمة عشوائية (64 حرف hex) لا تطابق أي كلمة مرور ولا يقبلها bcrypt
            passwordHash: crypto.randomBytes(32).toString("hex"),
            resetToken: null,
            resetTokenExpiry: null,
            verificationToken: null,
            verificationTokenExpiry: null,
          },
        })
      )
    );
    updatedPasswords += batch.length;
  }

  // تصفير أي رموز reset/verification متبقية حتى على حسابات غير bcrypt
  const clearedRes = await client.user.updateMany({
    where: LEGACY_TOKENS_FILTER,
    data: {
      resetToken: null,
      resetTokenExpiry: null,
      verificationToken: null,
      verificationTokenExpiry: null,
    },
  });

  return {
    mode: "execute",
    bcryptTotal,
    bcryptUnverified,
    bcryptVerified,
    withResetOrVerificationTokens,
    updatedPasswords,
    clearedTokens: clearedRes.count,
  };
}

export function formatSummary(summary: InvalidationSummary): string {
  const lines = [
    summary.mode === "dry-run"
      ? "=== وضع المعاينة (DRY-RUN) — لم يُعدَّل أي سجل ==="
      : "=== تم التنفيذ (EXECUTE) ===",
    `• حسابات تحمل كلمة مرور bcrypt: ${summary.bcryptTotal}`,
    `  - غير موثّقة (is_verified = false): ${summary.bcryptUnverified}`,
    `  - موثّقة (is_verified = true): ${summary.bcryptVerified}`,
    `• حسابات تحمل reset_token أو verification_token: ${summary.withResetOrVerificationTokens}`,
  ];

  if (summary.mode === "execute") {
    lines.push(
      `• كلمات المرور المُبطَلة: ${summary.updatedPasswords}`,
      `• السجلات الإضافية التي صُفّرت رموزها: ${summary.clearedTokens}`
    );
  } else {
    lines.push(
      "لتطبيق التعديل فعلياً أعد تشغيل السكربت مع العلم --execute بعد أخذ نسخة احتياطية."
    );
  }

  return lines.join("\n");
}

async function main() {
  const execute = process.argv.includes("--execute");
  const summary = await runInvalidateLegacyPasswords(defaultPrisma, { execute });
  console.log(formatSummary(summary));
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("فشل تشغيل السكربت:", err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await defaultPrisma.$disconnect();
    });
}
