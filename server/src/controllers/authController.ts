import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import * as authService from "../services/authService";
import * as otpService from "../services/otpService";

// ——— POST /api/auth/otp/request ———
// يرسل رمز تحقق إلى البريد. الاستجابة موحّدة دائماً (لا تكشف إن كان البريد
// مسجلاً) ولا تتضمن الرمز أبداً.
export const requestOtp = asyncHandler(async (req: Request, res: Response) => {
  const { email, mode, name, companyName } = req.body;

  const result = await otpService.requestOtp({
    email,
    mode,
    name,
    companyName,
    ip: req.ip,
  });

  res.status(200).json({
    success: true,
    message: result.message,
    retryAfter: result.retryAfter,
    expiresIn: result.expiresIn,
  });
});

// ——— POST /api/auth/otp/verify ———
// لا تُنشأ الجلسة إلا عند صحة الرمز.
export const verifyOtp = asyncHandler(async (req: Request, res: Response) => {
  const { email, code } = req.body;

  const user = await otpService.verifyOtp({ email, code });

  const { token, refreshToken } = authService.issueSessionTokens(user.id, user.email, "otp");

  res.status(200).json({
    success: true,
    token,
    refreshToken,
    hasWorkspace: user.hasWorkspace,
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      subscriptionTier: user.subscriptionTier,
      subscriptionStatus: user.subscriptionStatus,
    },
  });
});

// ——— POST /api/auth/refresh-token ———
export const refreshToken = asyncHandler(
  async (req: Request, res: Response) => {
    const { refreshToken } = req.body;

    const result = await authService.refreshToken(refreshToken);

    res.status(200).json({
      success: true,
      token: result.token,
      refreshToken: result.refreshToken,
    });
  }
);

// ——— POST /api/auth/logout ———
export const logout = asyncHandler(async (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "تم تسجيل الخروج بنجاح.",
  });
});
