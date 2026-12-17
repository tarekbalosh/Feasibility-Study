import { describe, it, expect, vi, beforeEach } from "vitest";
import jwt from "jsonwebtoken";

// ——— قاعدة بيانات وهمية في الذاكرة (تحاكي ما يستخدمه otpService فقط) ———
type Row = Record<string, any>;
const db = vi.hoisted(() => ({
  otps: [] as Row[],
  users: [] as Row[],
  invites: 0,
  seq: 0,
  sent: [] as Array<{ email: string; code: string }>,
  sendOk: true,
}));

const matchField = (value: any, cond: any): boolean => {
  if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
    if ("gt" in cond && !(value > cond.gt)) return false;
    if ("lt" in cond && !(value < cond.lt)) return false;
    return true;
  }
  return value === cond;
};
const matches = (row: Row, where: Row = {}) =>
  Object.entries(where).every(([k, c]) => matchField(row[k] ?? null, c));

vi.mock("../src/config/prisma", () => ({
  prisma: {
    authOtp: {
      count: async ({ where }: any) => db.otps.filter((r) => matches(r, where)).length,
      findFirst: async ({ where }: any) =>
        db.otps
          .filter((r) => matches(r, where))
          .sort((a, b) => b.createdAt - a.createdAt || b.seq - a.seq)[0] ?? null,
      findUnique: async ({ where }: any) => db.otps.find((r) => r.id === where.id) ?? null,
      create: async ({ data }: any) => {
        const row = {
          id: `otp-${++db.seq}`,
          seq: db.seq,
          attempts: 0,
          usedAt: null,
          invalidatedAt: null,
          createdAt: new Date(),
          ...data,
        };
        db.otps.push(row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = db.otps.find((r) => r.id === where.id)!;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        const rows = db.otps.filter((r) => matches(r, where));
        rows.forEach((r) => {
          for (const [k, v] of Object.entries<any>(data)) {
            r[k] = v && typeof v === "object" && "increment" in v ? r[k] + v.increment : v;
          }
        });
        return { count: rows.length };
      },
      deleteMany: async () => ({ count: 0 }),
    },
    user: {
      findUnique: async ({ where }: any) => db.users.find((u) => u.email === where.email) ?? null,
      create: async ({ data }: any) => {
        const u = { id: `user-${db.users.length + 1}`, subscriptionTier: "free", subscriptionStatus: "none", ...data };
        db.users.push(u);
        return u;
      },
      update: async ({ where, data }: any) => {
        const u = db.users.find((x) => x.id === where.id)!;
        Object.assign(u, data);
        return u;
      },
    },
    workspaceInvite: { count: async () => db.invites },
    workspace: { create: async () => ({ id: "ws-1" }) },
    workspaceMember: { create: async () => ({}) },
  },
}));

vi.mock("../src/utils/emailValidator", () => ({
  validateEmail: vi.fn(async (e: string) => e.trim().toLowerCase()),
}));
vi.mock("../src/services/workspaceService", () => ({
  hasActiveWorkspace: vi.fn(async () => true),
  linkPendingMemberships: vi.fn(async () => 0),
}));
vi.mock("../src/services/emailService", () => ({
  sendLoginOtpEmail: vi.fn(async (email: string, _name: string, code: string) => {
    if (!db.sendOk) return false;
    db.sent.push({ email, code });
    return true;
  }),
}));

import { requestOtp, verifyOtp, hashOtp, OTP_TTL_MS, OTP_GENERIC_MESSAGE } from "../src/services/otpService";
import { authMiddleware } from "../src/middleware/authMiddleware";
import { issueSessionTokens } from "../src/services/authService";
import { env } from "../src/config/env";

const EMAIL = "user@company.com";
const lastCode = () => db.sent[db.sent.length - 1].code;
/** تجاوز مهلة الـ 60 ثانية بإرجاع تاريخ آخر طلب للوراء */
const skipCooldown = () => db.otps.forEach((r) => (r.createdAt = new Date(r.createdAt.getTime() - 61_000)));
const code = (e: any) => e?.code;

async function expectErr(p: Promise<any>, errCode: string) {
  await expect(p).rejects.toMatchObject({ code: errCode });
}

beforeEach(() => {
  db.otps = [];
  db.users = [{ id: "user-0", email: EMAIL, name: "مستخدم", isVerified: true, subscriptionTier: "free", subscriptionStatus: "none" }];
  db.invites = 0;
  db.sent = [];
  db.sendOk = true;
  db.seq = 0;
});

describe("OTP — الدخول", () => {
  it("1) الرمز الصحيح ينشئ الجلسة", async () => {
    await requestOtp({ email: EMAIL, mode: "login", ip: "1.1.1.1" });
    const user = await verifyOtp({ email: EMAIL, code: lastCode() });
    expect(user.email).toBe(EMAIL);
    const { token } = issueSessionTokens(user.id, user.email, "otp");
    expect((jwt.verify(token, env.JWT_SECRET) as any).amr).toBe("otp");
  });

  it("2) الرمز الخاطئ يُرفض ولا يُنشئ جلسة، ويُحتسب كمحاولة", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const wrong = lastCode() === "000000" ? "111111" : "000000";
    await expectErr(verifyOtp({ email: EMAIL, code: wrong }), "OTP_INVALID");
    expect(db.otps[0].attempts).toBe(1);
    // والصحيح بعده ما زال يعمل
    await expect(verifyOtp({ email: EMAIL, code: lastCode() })).resolves.toBeTruthy();
  });

  it("3) الرمز المنتهي مرفوض", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    db.otps[0].expiresAt = new Date(Date.now() - 1000);
    await expectErr(verifyOtp({ email: EMAIL, code: lastCode() }), "OTP_EXPIRED");
    expect(OTP_TTL_MS).toBe(10 * 60 * 1000);
  });

  it("4) الرمز المستخدم سابقاً مرفوض (مرة واحدة)", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const c = lastCode();
    await verifyOtp({ email: EMAIL, code: c });
    await expectErr(verifyOtp({ email: EMAIL, code: c }), "OTP_EXPIRED");
  });

  it("4b) الاستهلاك المتزامن: طلبان بالرمز الصحيح معاً ينجح واحد فقط", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const c = lastCode();
    const results = await Promise.allSettled([
      verifyOtp({ email: EMAIL, code: c }),
      verifyOtp({ email: EMAIL, code: c }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("5) تجاوز 5 محاولات خاطئة يلغي الرمز حتى لو جاء الصحيح بعدها", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const good = lastCode();
    const wrong = good === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) await expectErr(verifyOtp({ email: EMAIL, code: wrong }), "OTP_INVALID");
    await expectErr(verifyOtp({ email: EMAIL, code: wrong }), "OTP_ATTEMPTS_EXCEEDED");
    await expectErr(verifyOtp({ email: EMAIL, code: good }), "OTP_ATTEMPTS_EXCEEDED");
  });

  it("6) الرمز مخزَّن مشفّراً وليس نصاً صريحاً", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const c = lastCode();
    expect(db.otps[0].codeHash).not.toContain(c);
    expect(db.otps[0].codeHash).toBe(hashOtp(EMAIL, c));
    expect(JSON.stringify(db.otps[0])).not.toContain(`"${c}"`);
  });

  it("7) طلب جديد يلغي الرمز السابق", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const first = lastCode();
    skipCooldown();
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    const second = lastCode();
    if (first !== second) await expectErr(verifyOtp({ email: EMAIL, code: first }), "OTP_INVALID");
    await expect(verifyOtp({ email: EMAIL, code: second })).resolves.toBeTruthy();
  });

  it("8) لا إعادة إرسال قبل 60 ثانية", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    await expect(requestOtp({ email: EMAIL, ip: "1.1.1.1" })).rejects.toMatchObject({
      code: "OTP_COOLDOWN",
      retryAfter: expect.any(Number),
    });
    expect(db.sent).toHaveLength(1);
  });

  it("9) حد الطلبات لكل بريد (5 في الساعة) ولكل IP (20 في الساعة)", async () => {
    for (let i = 0; i < 5; i++) {
      await requestOtp({ email: EMAIL, ip: "2.2.2.2" });
      skipCooldown();
    }
    await expectErr(requestOtp({ email: EMAIL, ip: "2.2.2.2" }), "OTP_RATE_LIMITED");

    db.otps = [];
    for (let i = 0; i < 20; i++) {
      await requestOtp({ email: `u${i}@company.com`, mode: "signup", name: "مستخدم", ip: "3.3.3.3" });
    }
    await expectErr(requestOtp({ email: "another@company.com", mode: "signup", name: "مستخدم", ip: "3.3.3.3" }), "OTP_RATE_LIMITED");
  });

  it("10) تسجيل الدخول ببريد غير مسجّل يعيد ACCOUNT_NOT_FOUND ويسمح بالتسجيل الفوري دون مهلة انتظار", async () => {
    await expect(
      requestOtp({ email: "ghost@company.com", mode: "login", ip: "1.1.1.2" })
    ).rejects.toMatchObject({ statusCode: 404, code: "ACCOUNT_NOT_FOUND" });
    expect(db.sent).toHaveLength(0);
    expect(db.otps).toHaveLength(0);

    // يمكنه الانتقال فوراً لإنشاء حساب جديد دون الاصطدام بمهلة الـ 60 ثانية
    await expect(
      requestOtp({ email: "ghost@company.com", mode: "signup", name: "مستخدم جديد", ip: "1.1.1.2" })
    ).resolves.toMatchObject({ message: OTP_GENERIC_MESSAGE });
    expect(db.sent.map((s) => s.email)).toEqual(["ghost@company.com"]);
  });

  it("10b) بريد غير مسجّل لكن لديه دعوة مساحة عمل معلّقة يُسمح له بطلب رمز في وضع الدخول", async () => {
    db.invites = 1;
    await expect(
      requestOtp({ email: "invited@company.com", mode: "login", ip: "1.1.1.3" })
    ).resolves.toMatchObject({ message: OTP_GENERIC_MESSAGE });
    expect(db.sent.map((s) => s.email)).toEqual(["invited@company.com"]);
  });

  it("11) فشل الإرسال يعيد خطأ واضحاً ويلغي الرمز", async () => {
    db.sendOk = false;
    await expectErr(requestOtp({ email: EMAIL, ip: "1.1.1.1" }), "OTP_SEND_FAILED");
    expect(db.otps[0].invalidatedAt).toBeTruthy();
  });

  it("12) الرمز بصيغة غير صحيحة مرفوض دون المساس بالمحاولات", async () => {
    await requestOtp({ email: EMAIL, ip: "1.1.1.1" });
    await expectErr(verifyOtp({ email: EMAIL, code: "12ab56" }), "OTP_INVALID");
    expect(db.otps[0].attempts).toBe(0);
  });
});

describe("OTP — إنشاء الحساب", () => {
  const NEW = "new@company.com";

  it("13) لا يُنشأ الحساب قبل تأكيد البريد، وبعد الرمز الصحيح يُنشأ مفعّلاً", async () => {
    await requestOtp({ email: NEW, mode: "signup", name: "سارة أحمد", ip: "4.4.4.4" });
    expect(db.users.find((u) => u.email === NEW)).toBeUndefined();
    await expectErr(verifyOtp({ email: NEW, code: "000000" }), "OTP_INVALID");
    expect(db.users.find((u) => u.email === NEW)).toBeUndefined();

    const user = await verifyOtp({ email: NEW, code: lastCode() });
    const created = db.users.find((u) => u.email === NEW)!;
    expect(created.isVerified).toBe(true);
    expect(created.name).toBe("سارة أحمد");
    expect(user.email).toBe(NEW);
  });

  it("14) التسجيل ببريد موجود يرسل رمزاً ولا يكشف وجوده", async () => {
    const res = await requestOtp({ email: EMAIL, mode: "signup", name: "اسم", ip: "4.4.4.4" });
    expect(res.message).toBe(OTP_GENERIC_MESSAGE);
    expect(db.sent).toHaveLength(1);
  });
});

describe("حسابات قديمة غير موثّقة", () => {
  it("توثيقها برمز OTP يُبطل كلمة المرور القديمة المجهولة المصدر", async () => {
    const legacyHash = "$2a$12$attackerChosenPasswordHashxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";
    db.users.push({
      id: "user-legacy",
      email: "victim@company.com",
      name: "ضحية",
      isVerified: false,
      passwordHash: legacyHash,
      subscriptionTier: "free",
      subscriptionStatus: "none",
    });
    await requestOtp({ email: "victim@company.com", ip: "5.5.5.5" });
    await verifyOtp({ email: "victim@company.com", code: lastCode() });
    const u = db.users.find((x) => x.id === "user-legacy")!;
    expect(u.isVerified).toBe(true);
    expect(u.passwordHash).not.toBe(legacyHash);
    expect(u.passwordHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("الدخول دون تحقق", () => {
  const run = (token?: string) =>
    new Promise<any>((resolve) => {
      const req: any = { headers: token ? { authorization: `Bearer ${token}` } : {} };
      authMiddleware(req, {} as any, (err?: any) => resolve({ err, req }));
    });

  it("15) رمز جلسة قديم بلا amr أو بطريقة pwd مرفوض", async () => {
    const legacy = jwt.sign({ userId: "user-0", email: EMAIL }, env.JWT_SECRET, { expiresIn: "1h" });
    expect((await run(legacy)).err?.statusCode).toBe(401);

    const legacyPwd = jwt.sign({ userId: "user-0", email: EMAIL, amr: "pwd" }, env.JWT_SECRET, { expiresIn: "1h" });
    expect((await run(legacyPwd)).err?.statusCode).toBe(401);
  });

  it("16) رمز توثيق البريد (بلا userId) لا يُقبل كجلسة", async () => {
    const t = jwt.sign({ email: EMAIL, isVerificationToken: true }, env.JWT_SECRET);
    expect((await run(t)).err?.statusCode).toBe(401);
  });

  it("17) لا رمز إطلاقاً مرفوض؛ وجلسة OTP صالحة مقبولة", async () => {
    expect((await run()).err?.statusCode).toBe(401);
    const { token } = issueSessionTokens("user-0", EMAIL, "otp");
    const { err, req } = await run(token);
    expect(err).toBeUndefined();
    expect(req.user.userId).toBe("user-0");
  });

  it("18) مسارات الدخول القديم وكلمة المرور محذوفة بالكامل", async () => {
    const routes = (await import("fs")).readFileSync(
      new URL("../src/routes/authRoutes.ts", import.meta.url),
      "utf8"
    );
    for (const removed of [
      "/instant-access",
      "/register",
      "/login",
      "/forgot-password",
      "/reset-password",
      "/verify-email",
      "/resend-verification",
      "/validate-email",
      "/cleanup-unverified",
    ]) {
      expect(routes).not.toContain(`"${removed}"`);
    }
  });
});
