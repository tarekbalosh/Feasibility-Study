import { describe, it, expect } from "vitest";
import { assertProductionConfig, collectProductionConfigErrors } from "../src/config/validateConfig";

const good = {
  NODE_ENV: "production",
  JWT_SECRET: "a".repeat(48),
  JWT_REFRESH_SECRET: "b".repeat(48),
  BREVO_API_KEY: "xkeysib-test",
  MAIL_FROM: "no-reply@example.com",
};

describe("فحص إعدادات الإنتاج عند الإقلاع", () => {
  it("إعدادات سليمة تمرّ", () => {
    expect(() => assertProductionConfig(good)).not.toThrow();
  });

  it("JWT_SECRET مفقود أو افتراضي يرفض التشغيل", () => {
    expect(() => assertProductionConfig({ ...good, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
    expect(() => assertProductionConfig({ ...good, JWT_SECRET: "" })).toThrow(/JWT_SECRET/);
    expect(() => assertProductionConfig({ ...good, JWT_SECRET: "default_jwt_secret" })).toThrow(/JWT_SECRET/);
    expect(() =>
      assertProductionConfig({ ...good, JWT_SECRET: "your_jwt_secret_key_here_change_in_production" })
    ).toThrow(/JWT_SECRET/);
  });

  it("JWT_REFRESH_SECRET الافتراضي يرفض التشغيل", () => {
    expect(() =>
      assertProductionConfig({ ...good, JWT_REFRESH_SECRET: "default_refresh_secret" })
    ).toThrow(/JWT_REFRESH_SECRET/);
  });

  it("BREVO_API_KEY أو عنوان المرسِل (MAIL_FROM / SMTP_USER) مفقود يرفض التشغيل", () => {
    expect(() => assertProductionConfig({ ...good, BREVO_API_KEY: "" })).toThrow(/BREVO_API_KEY/);
    expect(() => assertProductionConfig({ ...good, MAIL_FROM: undefined, SMTP_USER: undefined })).toThrow(/MAIL_FROM/);
    expect(() =>
      assertProductionConfig({ ...good, MAIL_FROM: undefined, SMTP_USER: "sender@example.com" })
    ).not.toThrow();
  });

  it("الرسالة تذكر أسماء الإعدادات ولا تُسرّب قيمها", () => {
    const secret = "default_jwt_secret";
    try {
      assertProductionConfig({ ...good, JWT_SECRET: secret, BREVO_API_KEY: "" });
      throw new Error("should throw");
    } catch (e: any) {
      expect(e.message).toContain("BREVO_API_KEY");
      expect(e.message).not.toContain(secret + "\n");
    }
    expect(collectProductionConfigErrors({ ...good, JWT_SECRET: "", BREVO_API_KEY: "" })).toHaveLength(2);
  });

  it("خارج الإنتاج لا يمنع التشغيل", () => {
    expect(() => assertProductionConfig({ NODE_ENV: "development" })).not.toThrow();
  });
});
