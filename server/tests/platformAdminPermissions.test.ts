import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { normalizePermissions, PLATFORM_PERMISSIONS } from "../src/config/platformPermissions";
import { hasPermission, systemAdminContext, type AdminContext } from "../src/services/platformAdminService";
import { requirePermission } from "../src/middleware/adminMiddleware";
import { ApiError } from "../src/utils/ApiError";
import { createAdminSessionCookie, verifyAdminSession } from "../../src/lib/adminSession";
import { getFirstPermittedAdminPath } from "../../src/config/platformPermissions";

describe("صلاحيات مسؤولي المنصة (Platform Admin Permissions)", () => {
  it("يضيف صلاحية العرض تلقائياً عند منح صلاحية الإدارة ويهمل القيم غير الصالحة", () => {
    const result = normalizePermissions(["users.manage", "feedback.manage", "unknown.perm", 123]);
    expect(result).toEqual(["users.view", "users.manage", "feedback.view", "feedback.manage"]);
  });

  it("المسؤول الأعلى يملك جميع الصلاحيات تلقائياً", () => {
    const superAdmin = systemAdminContext();
    for (const perm of PLATFORM_PERMISSIONS) {
      expect(hasPermission(superAdmin, perm)).toBe(true);
    }
  });

  it("المسؤول المخصّص يملك الصلاحيات الممنوحة له فقط", () => {
    const admin: AdminContext = {
      id: "user-1",
      name: "أحمد",
      email: "ahmed@example.com",
      role: "admin",
      permissions: ["overview.view", "tools.view"],
      isOwner: false,
    };

    expect(hasPermission(admin, "overview.view")).toBe(true);
    expect(hasPermission(admin, "tools.view")).toBe(true);
    expect(hasPermission(admin, "tools.manage")).toBe(false);
    expect(hasPermission(admin, "admins.manage")).toBe(false);
    expect(hasPermission(undefined, "overview.view")).toBe(false);
  });

  it("وسيط requirePermission يسمح بالمرور عند توفر الصلاحية ويرفض بـ 403 عند غيابها", () => {
    const mw = requirePermission("admins.manage");

    const allowedReq = {
      admin: {
        id: "user-1",
        name: "سارة",
        email: "sara@example.com",
        role: "admin",
        permissions: ["admins.manage"],
        isOwner: false,
      },
    } as any;

    let allowedErr: unknown = "NOT_CALLED";
    mw(allowedReq, {} as any, (err?: unknown) => {
      allowedErr = err;
    });
    expect(allowedErr).toBeUndefined();

    const deniedReq = {
      admin: {
        id: "user-2",
        name: "خالد",
        email: "khaled@example.com",
        role: "admin",
        permissions: ["overview.view", "users.view"],
        isOwner: false,
      },
    } as any;

    let deniedErr: unknown = null;
    mw(deniedReq, {} as any, (err?: unknown) => {
      deniedErr = err;
    });
    expect(deniedErr).toBeInstanceOf(ApiError);
    expect((deniedErr as ApiError).statusCode).toBe(403);
    expect((deniedErr as ApiError).code).toBe("ACCESS_DENIED");
  });

  it("يوجه المسؤول إلى أول مسار مصرّح له عند غياب overview.view", () => {
    expect(getFirstPermittedAdminPath("super_admin", [])).toBe("/admin/dashboard");
    expect(getFirstPermittedAdminPath("admin", ["tools.view", "logs.view"])).toBe("/admin/tools");
    expect(getFirstPermittedAdminPath("admin", ["admins.manage"])).toBe("/admin/admins");
  });
});

describe("جلسة لوحة تحكم المنصة الموقّعة (Admin Session Cookie)", () => {
  const prevSecret = process.env.ADMIN_SESSION_SECRET;

  beforeEach(() => {
    process.env.ADMIN_SESSION_SECRET = "test-secret-key-for-hmac-verification";
  });

  afterEach(() => {
    if (prevSecret === undefined) {
      delete process.env.ADMIN_SESSION_SECRET;
    } else {
      process.env.ADMIN_SESSION_SECRET = prevSecret;
    }
  });

  const extractCookieValue = (header: string) => header.split(";")[0].split("=").slice(1).join("=");

  it("يتحقق بنجاح من كعكة جلسة مستخدم مسؤول موقّعة ويرفض التلاعب أو القيم القديمة", () => {
    const cookieHeader = createAdminSessionCookie({ t: "user", uid: "user-42" }, 3600);
    const cookieVal = extractCookieValue(cookieHeader);

    const parsed = verifyAdminSession(cookieVal);
    expect(parsed).not.toBeNull();
    expect(parsed?.t).toBe("user");
    if (parsed?.t === "user") {
      expect(parsed.uid).toBe("user-42");
    }

    // رفض الكعكة الثابتة القديمة غير الموقّعة
    expect(verifyAdminSession("authenticated")).toBeNull();

    // رفض الكعكة المتلاعب بها
    expect(verifyAdminSession(`${cookieVal}tampered`)).toBeNull();

    // رفض الكعكة المنتهية
    const expiredHeader = createAdminSessionCookie({ t: "pwd" }, -10);
    expect(verifyAdminSession(extractCookieValue(expiredHeader))).toBeNull();
  });
});
