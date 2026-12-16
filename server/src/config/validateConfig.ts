/**
 * فحص إعدادات الإنتاج عند الإقلاع.
 * في الإنتاج يرفض الخادم التشغيل إذا كان أي إعداد أمني ناقصاً أو بقيمة
 * افتراضية/تجريبية — فلا يعمل بصمت بمفتاح JWT معروف للجميع أو بلا
 * قدرة على إرسال رموز OTP. لا تُطبع قيم الأسرار أبداً، فقط أسماؤها.
 */

/** قيم افتراضية أو تجريبية معروفة لا يجوز استخدامها كسرّ في الإنتاج */
const KNOWN_PLACEHOLDER_SECRETS = new Set([
  "default_jwt_secret",
  "default_refresh_secret",
  "your_jwt_secret_key_here_change_in_production",
  "your_jwt_refresh_secret_key_here_change_in_production",
  "change_this_to_a_strong_secret",
  "secret",
  "changeme",
]);

function isMissingOrPlaceholder(value: string | undefined): boolean {
  const v = (value ?? "").trim();
  return !v || KNOWN_PLACEHOLDER_SECRETS.has(v.toLowerCase());
}

export function collectProductionConfigErrors(
  environment: Record<string, string | undefined> = process.env
): string[] {
  const errors: string[] = [];

  if (isMissingOrPlaceholder(environment.JWT_SECRET)) {
    errors.push("JWT_SECRET مفقود أو بقيمته الافتراضية/التجريبية.");
  }
  if (isMissingOrPlaceholder(environment.JWT_REFRESH_SECRET)) {
    errors.push("JWT_REFRESH_SECRET مفقود أو بقيمته الافتراضية/التجريبية.");
  }
  if (!(environment.BREVO_API_KEY ?? "").trim()) {
    errors.push("BREVO_API_KEY مفقود — لا يمكن إرسال رموز التحقق.");
  }
  const mailFrom = (environment.MAIL_FROM ?? "").trim() || (environment.SMTP_USER ?? "").trim();
  if (!mailFrom) {
    errors.push("MAIL_FROM (أو SMTP_USER) مفقود — لا يمكن تحديد عنوان المرسِل.");
  }

  return errors;
}

/** يُستدعى مرة واحدة قبل فتح الاتصال بقاعدة البيانات */
export function assertProductionConfig(
  environment: Record<string, string | undefined> = process.env
): void {
  if (environment.NODE_ENV !== "production") return;

  const errors = collectProductionConfigErrors(environment);
  if (errors.length === 0) return;

  throw new Error(
    `إعدادات الإنتاج غير آمنة، رُفض التشغيل:\n - ${errors.join("\n - ")}`
  );
}
