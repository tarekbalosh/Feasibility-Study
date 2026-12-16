import { Router } from "express";
import { body } from "express-validator";
import * as authController from "../controllers/authController";
import { validateRequest } from "../middleware/validateRequest";
import {
  authRateLimiter,
  otpRequestLimiter,
  otpVerifyLimiter,
} from "../middleware/rateLimiter";

const router = Router();

// Apply stricter rate limiting to auth routes
router.use(authRateLimiter);

// ─────────────────────────────────────────────────────────────
//  الدخول وإنشاء الحساب برمز تحقق (OTP) يُرسل إلى البريد فقط.
//  (أُزيلت مسارات كلمة المرور ومسار instant-access القديم بالكامل.)
// ─────────────────────────────────────────────────────────────

// ——— POST /api/auth/otp/request ———
router.post(
  "/otp/request",
  otpRequestLimiter,
  validateRequest([
    body("email")
      .trim()
      .isEmail()
      .normalizeEmail()
      .withMessage("صيغة البريد الإلكتروني غير صحيحة."),
    body("mode")
      .optional({ values: "falsy" })
      .isIn(["login", "signup"])
      .withMessage("وضع المصادقة غير صالح."),
    body("name")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ min: 2, max: 100 })
      .withMessage("الاسم الكامل يجب أن يكون بين 2 و 100 حرف."),
    body("companyName")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 100 })
      .withMessage("اسم الشركة / المؤسسة يجب ألا يتجاوز 100 حرف."),
  ]),
  authController.requestOtp
);

// ——— POST /api/auth/otp/verify ———
router.post(
  "/otp/verify",
  otpVerifyLimiter,
  validateRequest([
    body("email")
      .trim()
      .isEmail()
      .normalizeEmail()
      .withMessage("صيغة البريد الإلكتروني غير صحيحة."),
    body("code")
      .trim()
      .matches(/^\d{6}$/)
      .withMessage("رمز خاطئ. أدخل الرمز المكوّن من 6 أرقام."),
  ]),
  authController.verifyOtp
);

// ——— POST /api/auth/refresh-token ———
router.post(
  "/refresh-token",
  validateRequest([
    body("refreshToken")
      .notEmpty()
      .withMessage("رمز التحديث مطلوب."),
  ]),
  authController.refreshToken
);

// ——— POST /api/auth/logout ———
router.post("/logout", authController.logout);

export default router;
