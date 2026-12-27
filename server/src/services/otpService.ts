import crypto from "crypto";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { logger } from "../utils/logger";
import { validateEmail } from "../utils/emailValidator";
import { sendLoginOtpEmail } from "./emailService";
import { hasActiveWorkspace, linkPendingMemberships } from "./workspaceService";

// ——————————————————————————————————————————————
// الدخول وإنشاء الحساب برمز تحقق (OTP) يُرسل إلى البريد
// ——————————————————————————————————————————————

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000; // صلاحية الرمز: 10 دقائق
export const OTP_MAX_ATTEMPTS = 5; // أقصى محاولات خاطئة
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // مهلة إعادة الإرسال
export const OTP_MAX_PER_EMAIL_PER_HOUR = 5;
export const OTP_MAX_PER_IP_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

/** الرسالة الموحّدة — لا تكشف إن كان البريد مسجلاً */
export const OTP_GENERIC_MESSAGE = "إذا كان البريد مسجلًا فسيصلك رمز";

export type OtpMode = "login" | "signup";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** توليد رمز من 6 أرقام بمولد عشوائي آمن تشفيرياً (CSPRNG) */
export function generateOtpCode(): string {
  return crypto.randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, "0");
}

/** تشفير الرمز: HMAC-SHA256 مرتبط بالبريد وبسرّ الخادم — لا يُخزَّن نصاً صريحاً */
export function hashOtp(email: string, code: string): string {
  return crypto
    .createHmac("sha256", env.OTP_PEPPER)
    .update(`${normalizeEmail(email)}:${code}`)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function otpError(status: number, code: string, message: string, extra?: Record<string, unknown>) {
  const err = new ApiError(status, code, message);
  if (extra) Object.assign(err, extra);
  return err;
}

// ——————————————————————————————————————————————
// طلب رمز
// ——————————————————————————————————————————————
export interface RequestOtpInput {
  email: string;
  mode?: OtpMode;
  name?: string;
  companyName?: string;
  ip?: string;
}

export async function requestOtp(input: RequestOtpInput) {
  const email = normalizeEmail(input.email);
  const mode: OtpMode = input.mode === "signup" ? "signup" : "login";
  const name = input.name?.trim() || "";
  const companyName = input.companyName?.trim() || "";
  const ip = input.ip || null;
  const now = new Date();

  if (mode === "signup" && name.length < 2) {
    throw ApiError.invalidInput("الاسم الكامل مطلوب لإنشاء الحساب.");
  }

  // ——— الحدود: لكل بريد ولكل IP (تُطبَّق قبل أي فحص للحساب فلا تكشف وجوده) ———
  const since = new Date(now.getTime() - HOUR_MS);
  const [perEmail, perIp, latest] = await Promise.all([
    prisma.authOtp.count({ where: { email, createdAt: { gt: since } } }),
    ip ? prisma.authOtp.count({ where: { ip, createdAt: { gt: since } } }) : Promise.resolve(0),
    prisma.authOtp.findFirst({ where: { email }, orderBy: { createdAt: "desc" } }),
  ]);

  if (latest) {
    const elapsed = now.getTime() - latest.createdAt.getTime();
    if (elapsed < OTP_RESEND_COOLDOWN_MS) {
      const retryAfter = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
      throw otpError(
        429,
        "OTP_COOLDOWN",
        `يرجى الانتظار ${retryAfter} ثانية قبل طلب رمز جديد.`,
        { retryAfter }
      );
    }
  }
  if (perEmail >= OTP_MAX_PER_EMAIL_PER_HOUR || perIp >= OTP_MAX_PER_IP_PER_HOUR) {
    throw otpError(429, "OTP_RATE_LIMITED", "طلبات كثيرة. يرجى المحاولة بعد قليل.", {
      retryAfter: 15 * 60,
    });
  }

  // ——— التحقق من أهلية البريد لاستلام رمز ———
  const user = await prisma.user.findUnique({ where: { email } });
  let eligible = !!user;
  if (!eligible) {
    const invites = await prisma.workspaceInvite.count({ where: { email, accepted: false } });
    eligible = invites > 0 || mode === "signup";
  }

  // عند محاولة تسجيل الدخول ببريد غير مسجّل (ولا توجد له دعوة معلّقة):
  // نُرجع ACCOUNT_NOT_FOUND دون إنشاء سجل OTP حتى يتمكّن المستخدم من
  // الانتقال فوراً لإنشاء حساب جديد دون الاصطدام بمهلة الـ 60 ثانية.
  if (!eligible) {
    throw otpError(
      404,
      "ACCOUNT_NOT_FOUND",
      "هذا البريد الإلكتروني غير مسجّل لدينا. أكمل بياناتك لإنشاء حساب جديد."
    );
  }

  // التحقق الثقيل من البريد (MX/قابل للاستخدام مرة واحدة) عند إنشاء حساب جديد فقط
  if (!user && mode === "signup") {
    await validateEmail(email);
  }

  const code = generateOtpCode();

  // طلب جديد يلغي كل رمز سابق غير مستخدم
  await prisma.authOtp.updateMany({
    where: { email, usedAt: null, invalidatedAt: null },
    data: { invalidatedAt: now },
  });

  const record = await prisma.authOtp.create({
    data: {
      email,
      purpose: mode,
      codeHash: hashOtp(email, code),
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      deliverable: true,
      pendingName: mode === "signup" && !user ? name.slice(0, 100) : null,
      pendingCompany: mode === "signup" && !user && companyName ? companyName.slice(0, 100) : null,
      ip,
    },
  });

  const sent = await sendLoginOtpEmail(email, user?.name || name || "", code);
  if (!sent) {
    await prisma.authOtp.update({
      where: { id: record.id },
      data: { invalidatedAt: new Date() },
    });
    logger.error(`[OTP] فشل إرسال رمز التحقق (otp=${record.id})`);
    throw otpError(503, "OTP_SEND_FAILED", "تعذّر إرسال رمز التحقق. حاول مجدداً بعد قليل.");
  }

  return {
    message: OTP_GENERIC_MESSAGE,
    retryAfter: OTP_RESEND_COOLDOWN_MS / 1000,
    expiresIn: OTP_TTL_MS / 1000,
  };
}

// ——————————————————————————————————————————————
// التحقق من الرمز وإنشاء الجلسة
// ——————————————————————————————————————————————
export async function verifyOtp(input: { email: string; code: string }) {
  const email = normalizeEmail(input.email);
  const code = (input.code || "").trim();
  const now = new Date();

  if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)) {
    throw otpError(400, "OTP_INVALID", "رمز خاطئ. أدخل الرمز المكوّن من 6 أرقام.");
  }

  const record = await prisma.authOtp.findFirst({
    where: { email },
    orderBy: { createdAt: "desc" },
  });

  const expired = () =>
    otpError(400, "OTP_EXPIRED", "الرمز منتهي الصلاحية أو سبق استخدامه. اطلب رمزاً جديداً.");

  if (!record || record.usedAt) throw expired();

  if (record.invalidatedAt) {
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      throw otpError(429, "OTP_ATTEMPTS_EXCEEDED", "تجاوزت عدد المحاولات المسموح. اطلب رمزاً جديداً.");
    }
    throw expired();
  }

  if (record.expiresAt.getTime() <= now.getTime()) {
    await prisma.authOtp.updateMany({
      where: { id: record.id, invalidatedAt: null },
      data: { invalidatedAt: now },
    });
    throw expired();
  }

  // احتساب المحاولة ذرّياً قبل المقارنة: التخمين المتوازي لا يتجاوز الحد
  const counted = await prisma.authOtp.updateMany({
    where: {
      id: record.id,
      usedAt: null,
      invalidatedAt: null,
      attempts: { lt: OTP_MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });
  if (counted.count === 0) {
    throw otpError(429, "OTP_ATTEMPTS_EXCEEDED", "تجاوزت عدد المحاولات المسموح. اطلب رمزاً جديداً.");
  }

  const matches = record.deliverable && safeEqualHex(record.codeHash, hashOtp(email, code));

  if (!matches) {
    const fresh = await prisma.authOtp.findUnique({ where: { id: record.id } });
    const attempts = fresh?.attempts ?? OTP_MAX_ATTEMPTS;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      // استُنفدت المحاولات: يُلغى الرمز نهائياً
      await prisma.authOtp.updateMany({
        where: { id: record.id, invalidatedAt: null },
        data: { invalidatedAt: new Date() },
      });
      throw otpError(429, "OTP_ATTEMPTS_EXCEEDED", "تجاوزت عدد المحاولات المسموح. اطلب رمزاً جديداً.");
    }
    throw otpError(400, "OTP_INVALID", "رمز خاطئ. تحقق منه وحاول مرة أخرى.", {
      attemptsLeft: OTP_MAX_ATTEMPTS - attempts,
    });
  }

  // استهلاك الرمز ذرّياً: مرة واحدة فقط حتى مع الطلبات المتزامنة
  const consumed = await prisma.authOtp.updateMany({
    where: { id: record.id, usedAt: null, invalidatedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (consumed.count === 0) throw expired();

  return completeSignIn(email, record.pendingName, record.pendingCompany);
}

/**
 * يُستدعى بعد إثبات ملكية البريد فقط: ينشئ الحساب إن لم يكن موجوداً
 * (ويفعّله)، ثم يجهّز مساحة العمل.
 */
async function completeSignIn(
  email: string,
  pendingName: string | null,
  pendingCompany: string | null
) {
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    user = await prisma.user.create({
      data: {
        name: pendingName && pendingName.length >= 2 ? pendingName : email.split("@")[0],
        email,
        // لا كلمة مرور في هذا المسار؛ العمود إلزامي فنضع قيمة عشوائية لا يعرفها أحد
        passwordHash: crypto.randomBytes(32).toString("hex"),
        isVerified: true,
        // الاستخدام مفتوح حالياً لأي مستخدم جديد (-1 = غير محدود)
        userLimit: {
          create: {
            generationsUsed: 0,
            generationsLimit: -1,
            resetAt: nextMonth,
          },
        },
      },
    });
  } else if (!user.isVerified) {
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        isVerified: true,
        verificationToken: null,
        verificationTokenExpiry: null,
        // حساب كان غير موثّق: قد يكون من سجّله هو من اختار كلمة مروره (وليس
        // مالك البريد). نُبطلها عند أول توثيق فعلي بالرمز، فلا تبقى
        // كلمة مرور مجهولة المصدر تفتح حساباً وُثّق للتوّ.
        passwordHash: crypto.randomBytes(32).toString("hex"),
      },
    });
  }

  await linkPendingMemberships(user.id, user.email).catch(() => 0);
  let workspaceExists = await hasActiveWorkspace(user.id);

  if (!workspaceExists) {
    const wsName = pendingCompany || user.name?.trim() || email.split("@")[0];
    const workspace = await prisma.workspace.create({
      data: { name: wsName, ownerId: user.id },
    });
    await prisma.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: user.id,
        email: user.email,
        role: "owner",
        status: "active",
        joinedAt: new Date(),
      },
    });
    workspaceExists = true;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    subscriptionTier: user.subscriptionTier,
    subscriptionStatus: user.subscriptionStatus,
    hasWorkspace: workspaceExists,
  };
}

/** حذف السجلات القديمة (للصيانة) */
export async function purgeExpiredOtps() {
  const cutoff = new Date(Date.now() - 24 * HOUR_MS);
  const res = await prisma.authOtp.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return res.count;
}
