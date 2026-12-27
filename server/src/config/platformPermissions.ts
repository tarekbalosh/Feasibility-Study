/**
 * صلاحيات لوحة تحكم المنصة (Platform Admin).
 * يجب أن تبقى متطابقة مع src/config/platformPermissions.ts في الواجهة.
 */
export const PLATFORM_PERMISSIONS = [
  "overview.view",
  "users.view",
  "users.manage",
  "workspaces.view",
  "projects.view",
  "tools.view",
  "tools.manage",
  "tool_runs.view",
  "payments.view",
  "limits.view",
  "limits.manage",
  "feedback.view",
  "feedback.manage",
  "logs.view",
  "admins.manage",
] as const;

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

export const PLATFORM_ROLES = ["super_admin", "admin"] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const isPlatformPermission = (value: unknown): value is PlatformPermission =>
  typeof value === "string" && (PLATFORM_PERMISSIONS as readonly string[]).includes(value);

export const isPlatformRole = (value: unknown): value is PlatformRole =>
  typeof value === "string" && (PLATFORM_ROLES as readonly string[]).includes(value);

/**
 * صلاحيات «الإدارة» تستلزم صلاحية «العرض» المقابلة —
 * نُضيفها تلقائياً حتى لا تُمنح صلاحية تعديل بلا قدرة على رؤية البيانات.
 */
const IMPLIED: Partial<Record<PlatformPermission, PlatformPermission[]>> = {
  "users.manage": ["users.view"],
  "tools.manage": ["tools.view"],
  "limits.manage": ["limits.view"],
  "feedback.manage": ["feedback.view"],
};

export const normalizePermissions = (input: unknown): PlatformPermission[] => {
  if (!Array.isArray(input)) return [];
  const set = new Set<PlatformPermission>();
  for (const p of input) {
    if (!isPlatformPermission(p)) continue;
    set.add(p);
    IMPLIED[p]?.forEach((i) => set.add(i));
  }
  return PLATFORM_PERMISSIONS.filter((p) => set.has(p));
};

