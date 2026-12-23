import rateLimit from "express-rate-limit";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Rate Limiter — تقييد الطلبات
 * Development: 1000 طلب / دقيقة واحدة (لتسهيل التطوير)
 * Production:  100 طلب / 15 دقيقة لكل IP
 */
export const rateLimiter = rateLimit({
  windowMs: isDev ? 60 * 1000 : 15 * 60 * 1000,
  max: 1000, // Increased from 100 to 1000 per 15 minutes in production
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "تم تجاوز الحد الأقصى للطلبات. حاول مجدداً بعد قليل.",
    },
  },
});

/**
 * Rate Limiter أشد للـ Auth routes
 * Development: 500 طلب / دقيقة واحدة (لتسهيل التطوير)
 * Production:  20 طلب / 15 دقيقة لكل IP
 */
export const authRateLimiter = rateLimit({
  windowMs: isDev ? 60 * 1000 : 15 * 60 * 1000,
  max: isDev ? 500 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "محاولات كثيرة. حاول مجدداً بعد قليل.",
    },
  },
});

/**
 * حدّ طلبات رمز OTP لكل IP (طبقة أولى؛ الحدود الدقيقة لكل بريد ولكل IP
 * وبالساعة تُطبَّق في otpService من قاعدة البيانات فتصمد بين النسخ).
 */
export const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "طلبات كثيرة. يرجى المحاولة بعد قليل.",
    },
  },
});

/** حدّ محاولات التحقق من الرمز لكل IP (إضافةً إلى حدّ 5 محاولات لكل رمز) */
export const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "محاولات كثيرة. يرجى المحاولة بعد قليل.",
    },
  },
});

/** حدّ إرسال ملاحظات الزوار العامة لمنع الإغراق */
export const publicFeedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "RATE_LIMIT_EXCEEDED",
      message: "تم إرسال عدة ملاحظات خلال وقت قصير. يرجى المحاولة لاحقًا.",
    },
  },
});
