import { describe, it, expect } from "vitest";
import {
  runInvalidateLegacyPasswords,
  formatSummary,
} from "../src/scripts/invalidateLegacyPasswords";

interface FakeUser {
  id: string;
  isVerified: boolean;
  passwordHash: string;
  resetToken: string | null;
  resetTokenExpiry: Date | null;
  verificationToken: string | null;
  verificationTokenExpiry: Date | null;
}

function makeFakeClient(initial: FakeUser[]) {
  const users: FakeUser[] = initial.map((u) => ({ ...u }));
  let writeCalls = 0;

  const matchesWhere = (u: FakeUser, where: any = {}): boolean => {
    if (where.passwordHash?.startsWith) {
      if (!u.passwordHash.startsWith(where.passwordHash.startsWith)) return false;
    }
    if (typeof where.isVerified === "boolean" && u.isVerified !== where.isVerified) {
      return false;
    }
    if (Array.isArray(where.OR)) {
      const any = where.OR.some((clause: any) =>
        Object.entries(clause).every(([k, cond]: [string, any]) => {
          const val = (u as any)[k];
          return cond && cond.not === null ? val !== null : val === cond;
        })
      );
      if (!any) return false;
    }
    return true;
  };

  const client: any = {
    user: {
      count: async ({ where }: any = {}) =>
        users.filter((u) => matchesWhere(u, where)).length,
      findMany: async ({ where }: any = {}) =>
        users.filter((u) => matchesWhere(u, where)).map((u) => ({ id: u.id })),
      update: ({ where, data }: any) => async () => {
        writeCalls++;
        const u = users.find((x) => x.id === where.id)!;
        Object.assign(u, data);
        return u;
      },
      updateMany: async ({ where, data }: any) => {
        writeCalls++;
        const matched = users.filter((u) => matchesWhere(u, where));
        matched.forEach((u) => Object.assign(u, data));
        return { count: matched.length };
      },
    },
    $transaction: async (ops: Array<() => Promise<any>>) => {
      const res = [];
      for (const op of ops) res.push(await op());
      return res;
    },
  };

  return { client, users, getWriteCalls: () => writeCalls };
}

const seed = (): FakeUser[] => [
  {
    id: "u1",
    isVerified: false,
    passwordHash: "$2a$12$oldUnverifiedHashxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    resetToken: null,
    resetTokenExpiry: null,
    verificationToken: "tok-1",
    verificationTokenExpiry: new Date(),
  },
  {
    id: "u2",
    isVerified: true,
    passwordHash: "$2b$12$oldVerifiedHashxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
    resetToken: "rst-2",
    resetTokenExpiry: new Date(),
    verificationToken: null,
    verificationTokenExpiry: null,
  },
  {
    id: "u3",
    isVerified: true,
    passwordHash: "a".repeat(64), // حساب OTP بالفعل
    resetToken: "rst-3",
    resetTokenExpiry: new Date(),
    verificationToken: null,
    verificationTokenExpiry: null,
  },
  {
    id: "u4",
    isVerified: true,
    passwordHash: "b".repeat(64), // حساب OTP نظيف
    resetToken: null,
    resetTokenExpiry: null,
    verificationToken: null,
    verificationTokenExpiry: null,
  },
];

describe("invalidateLegacyPasswords script", () => {
  it("الوضع الافتراضي (dry-run) يعرض الأعداد فقط ولا يُجري أي تعديل", async () => {
    const { client, users, getWriteCalls } = makeFakeClient(seed());
    const summary = await runInvalidateLegacyPasswords(client);

    expect(summary.mode).toBe("dry-run");
    expect(summary.bcryptTotal).toBe(2);
    expect(summary.bcryptUnverified).toBe(1);
    expect(summary.bcryptVerified).toBe(1);
    expect(summary.withResetOrVerificationTokens).toBe(3);
    expect(summary.updatedPasswords).toBe(0);
    expect(getWriteCalls()).toBe(0);
    expect(users[0].passwordHash.startsWith("$2a$")).toBe(true);

    const text = formatSummary(summary);
    expect(text).toContain("DRY-RUN");
    expect(text).toContain("2");
    expect(text).not.toContain("$2a$");
  });

  it("مع --execute يبطل كلمات مرور bcrypt بقيم عشوائية مختلفة ويصفّر كل الرموز دون مساس بحسابات OTP", async () => {
    const { client, users } = makeFakeClient(seed());
    const summary = await runInvalidateLegacyPasswords(client, { execute: true });

    expect(summary.mode).toBe("execute");
    expect(summary.updatedPasswords).toBe(2);
    expect(summary.clearedTokens).toBe(1); // u3 غير bcrypt لكن كان يحمل resetToken

    expect(users[0].passwordHash).toMatch(/^[0-9a-f]{64}$/);
    expect(users[1].passwordHash).toMatch(/^[0-9a-f]{64}$/);
    expect(users[0].passwordHash).not.toBe(users[1].passwordHash);
    expect(users[2].passwordHash).toBe("a".repeat(64));
    expect(users[3].passwordHash).toBe("b".repeat(64));

    for (const u of users) {
      expect(u.resetToken).toBeNull();
      expect(u.resetTokenExpiry).toBeNull();
      expect(u.verificationToken).toBeNull();
      expect(u.verificationTokenExpiry).toBeNull();
    }
  });
});
