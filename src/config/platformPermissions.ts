/**
 * صلاحيات لوحة تحكم المنصة — مطابقة لـ server/src/config/platformPermissions.ts
 */
export const PLATFORM_PERMISSIONS = [
  'overview.view',
  'users.view',
  'users.manage',
  'workspaces.view',
  'projects.view',
  'tools.view',
  'tools.manage',
  'tool_runs.view',
  'payments.view',
  'limits.view',
  'limits.manage',
  'feedback.view',
  'feedback.manage',
  'logs.view',
  'admins.manage',
] as const;

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];
export type PlatformRole = 'super_admin' | 'admin';

export const ROLE_LABELS: Record<PlatformRole, string> = {
  super_admin: 'مسؤول أعلى',
  admin: 'مسؤول',
};

export const PERMISSION_GROUPS: {
  title: string;
  items: { key: PlatformPermission; label: string; hint?: string }[];
}[] = [
  {
    title: 'نظرة عامة',
    items: [{ key: 'overview.view', label: 'عرض الإحصائيات العامة' }],
  },
  {
    title: 'المستخدمون',
    items: [
      { key: 'users.view', label: 'عرض المستخدمين' },
      { key: 'users.manage', label: 'تفعيل وإيقاف المستخدمين' },
    ],
  },
  {
    title: 'مساحات العمل والمشاريع',
    items: [
      { key: 'workspaces.view', label: 'عرض مساحات العمل' },
      { key: 'projects.view', label: 'عرض المشاريع' },
    ],
  },
  {
    title: 'الأدوات',
    items: [
      { key: 'tools.view', label: 'عرض الأدوات' },
      { key: 'tools.manage', label: 'تفعيل وتعطيل الأدوات' },
      { key: 'tool_runs.view', label: 'عرض سجل الأدوات' },
    ],
  },
  {
    title: 'المالية والحدود',
    items: [
      { key: 'payments.view', label: 'عرض المدفوعات' },
      { key: 'limits.view', label: 'عرض حدود الاستخدام' },
      { key: 'limits.manage', label: 'تعديل حدود الاستخدام' },
    ],
  },
  {
    title: 'ملاحظات العملاء',
    items: [
      { key: 'feedback.view', label: 'عرض الملاحظات' },
      { key: 'feedback.manage', label: 'تحديث وحذف الملاحظات' },
    ],
  },
  {
    title: 'النظام',
    items: [
      { key: 'logs.view', label: 'عرض سجل النشاطات' },
      {
        key: 'admins.manage',
        label: 'إدارة مسؤولي المنصة',
        hint: 'إضافة مسؤولين وتعديل صلاحياتهم (ضمن صلاحياته فقط)',
      },
    ],
  },
];

/** صلاحيات «الإدارة» تستلزم صلاحية «العرض» */
export const IMPLIED_PERMISSIONS: Partial<Record<PlatformPermission, PlatformPermission[]>> = {
  'users.manage': ['users.view'],
  'tools.manage': ['tools.view'],
  'limits.manage': ['limits.view'],
  'feedback.manage': ['feedback.view'],
};

/** عكس التبعية: عند إزالة صلاحية «العرض» تُزال صلاحية «الإدارة» المرتبطة بها */
export const DEPENDENT_PERMISSIONS: Partial<Record<PlatformPermission, PlatformPermission[]>> = {
  'users.view': ['users.manage'],
  'tools.view': ['tools.manage'],
  'limits.view': ['limits.manage'],
  'feedback.view': ['feedback.manage'],
};

export const PERMISSION_LABELS: Record<PlatformPermission, string> = Object.fromEntries(
  PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => [i.key, i.label]))
) as Record<PlatformPermission, string>;

/** المسارات المرتبطة بكل صلاحية عرض بترتيب الأولوية في القائمة الجانبية */
export const ADMIN_ROUTE_PERMISSIONS: { href: string; permission: PlatformPermission }[] = [
  { href: '/admin/dashboard', permission: 'overview.view' },
  { href: '/admin/users', permission: 'users.view' },
  { href: '/admin/workspaces', permission: 'workspaces.view' },
  { href: '/admin/projects', permission: 'projects.view' },
  { href: '/admin/tools', permission: 'tools.view' },
  { href: '/admin/tool-runs', permission: 'tool_runs.view' },
  { href: '/admin/payments', permission: 'payments.view' },
  { href: '/admin/limits', permission: 'limits.view' },
  { href: '/admin/feedback', permission: 'feedback.view' },
  { href: '/admin/logs', permission: 'logs.view' },
  { href: '/admin/admins', permission: 'admins.manage' },
];

export function getFirstPermittedAdminPath(
  role: PlatformRole | null | undefined,
  permissions: readonly string[] | null | undefined
): string {
  if (role === 'super_admin') return '/admin/dashboard';
  const set = new Set(permissions ?? []);
  const first = ADMIN_ROUTE_PERMISSIONS.find((r) => set.has(r.permission));
  return first?.href ?? '/admin/dashboard';
}

