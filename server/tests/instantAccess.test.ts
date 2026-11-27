import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFindUnique = vi.fn();
const mockInviteCount = vi.fn();
const mockUserCreate = vi.fn();
const mockUserUpdate = vi.fn();
const mockWorkspaceCreate = vi.fn();
const mockMemberCreate = vi.fn();

vi.mock("../src/config/prisma", () => ({
  prisma: {
    user: {
      findUnique: (...args: any[]) => mockFindUnique(...args),
      create: (...args: any[]) => mockUserCreate(...args),
      update: (...args: any[]) => mockUserUpdate(...args),
    },
    workspaceInvite: {
      count: (...args: any[]) => mockInviteCount(...args),
    },
    workspace: {
      create: (...args: any[]) => mockWorkspaceCreate(...args),
    },
    workspaceMember: {
      create: (...args: any[]) => mockMemberCreate(...args),
    },
  },
}));

vi.mock("../src/utils/emailValidator", () => ({
  validateEmail: vi.fn(async (email: string) => email.trim().toLowerCase()),
}));

vi.mock("../src/services/workspaceService", () => ({
  hasActiveWorkspace: vi.fn(async () => true),
  linkPendingMemberships: vi.fn(async () => 0),
}));

import { instantAccess } from "../src/services/instantAccessService";

describe("instantAccess — فصْل تسجيل الدخول عن إنشاء حساب جديد", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInviteCount.mockResolvedValue(0);
  });

  it("1) تسجيل دخول بحساب موجود يعيد بيانات المستخدم دون خطأ", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      email: "existing@company.com",
      name: "أحمد محمد",
      isVerified: true,
      subscriptionTier: "free",
      subscriptionStatus: "none",
    });

    const res = await instantAccess({
      email: "existing@company.com",
      mode: "login",
    });

    expect(res.notRegistered).toBe(false);
    expect(res.alreadyRegistered).toBe(false);
    expect(res.needsName).toBe(false);
    if (!res.notRegistered && !res.alreadyRegistered && !res.needsName) {
      expect(res.id).toBe("user-1");
      expect(res.email).toBe("existing@company.com");
    }
    expect(mockUserCreate).not.toHaveBeenCalled();
  });

  it("2) تسجيل دخول ببريد غير مسجّل لا ينشئ حساباً تلقائياً ويعيد notRegistered: true", async () => {
    mockFindUnique.mockResolvedValue(null);

    const res = await instantAccess({
      email: "newuser@company.com",
      mode: "login",
    });

    expect(res.notRegistered).toBe(true);
    expect(mockUserCreate).not.toHaveBeenCalled();
  });

  it("3) إنشاء حساب جديد ببريد جديد ينشئ الحساب ويدخل المستخدم مباشرة", async () => {
    mockFindUnique.mockResolvedValue(null);
    mockUserCreate.mockResolvedValue({
      id: "user-new",
      email: "newuser@company.com",
      name: "محمد الحربي",
      isVerified: true,
      subscriptionTier: "free",
      subscriptionStatus: "none",
    });

    const res = await instantAccess({
      email: "newuser@company.com",
      name: "محمد الحربي",
      companyName: "شركة الحربي للتقنية",
      mode: "signup",
    });

    expect(res.notRegistered).toBe(false);
    expect(res.alreadyRegistered).toBe(false);
    expect(res.needsName).toBe(false);
    expect(mockUserCreate).toHaveBeenCalledTimes(1);
    expect(mockUserCreate.mock.calls[0][0].data).toMatchObject({
      name: "محمد الحربي",
      email: "newuser@company.com",
      isVerified: true,
    });
  });

  it("4) إنشاء حساب ببريد مسجل مسبقاً يعيد alreadyRegistered: true ولا يعيد إنشاء الحساب", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user-1",
      email: "existing@company.com",
      name: "أحمد محمد",
      isVerified: true,
      subscriptionTier: "free",
      subscriptionStatus: "none",
    });

    const res = await instantAccess({
      email: "existing@company.com",
      name: "اسم آخر",
      mode: "signup",
    });

    expect(res.alreadyRegistered).toBe(true);
    expect(mockUserCreate).not.toHaveBeenCalled();
  });
});
