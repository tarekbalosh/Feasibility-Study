import jwt, { SignOptions } from "jsonwebtoken";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

// ——————————————————————————————————————————————
// Generate JWT Tokens (OTP-only sessions)
// ——————————————————————————————————————————————

/**
 * طريقة المصادقة المسجّلة في الرمز (amr):
 *  - "otp": رمز تحقق أُرسل إلى البريد (المسار الوحيد المعتمد)
 * أي رمز جلسة بلا هذا الحقل أو بطريقة قديمة (مثل instant-access أو pwd)
 * يُرفض في authMiddleware وrefreshToken وسوكيت الدردشة.
 */
export type AuthMethod = "otp";

function generateAccessToken(userId: string, email: string, amr: AuthMethod): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as string & SignOptions["expiresIn"],
  };
  return jwt.sign({ userId, email, amr }, env.JWT_SECRET, options);
}

function generateRefreshToken(userId: string, email: string, amr: AuthMethod): string {
  const options: SignOptions = {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as string & SignOptions["expiresIn"],
  };
  return jwt.sign({ userId, email, amr }, env.JWT_REFRESH_SECRET, options);
}

/**
 * إصدار رموز الجلسة بعد إثبات ملكية البريد برمز OTP.
 */
export function issueSessionTokens(userId: string, email: string, amr: AuthMethod = "otp") {
  return {
    token: generateAccessToken(userId, email, amr),
    refreshToken: generateRefreshToken(userId, email, amr),
  };
}

// ——————————————————————————————————————————————
// Refresh Token
// ——————————————————————————————————————————————
export async function refreshToken(token: string) {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as {
      userId: string;
      email: string;
      amr?: string;
    };

    // رمز تحديث من جلسة قديمة (غير OTP) → مرفوض
    if (!decoded.userId || decoded.amr !== "otp") {
      throw ApiError.authExpired("انتهت الجلسة. يرجى تسجيل الدخول برمز التحقق.");
    }

    // Verify user still exists
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      throw ApiError.authRequired("المستخدم غير موجود.");
    }

    const newAccessToken = generateAccessToken(user.id, user.email, "otp");
    const newRefreshToken = generateRefreshToken(user.id, user.email, "otp");

    return {
      token: newAccessToken,
      refreshToken: newRefreshToken,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw ApiError.authExpired("رمز التحديث غير صالح أو منتهي الصلاحية.");
  }
}
