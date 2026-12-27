import React, { useMemo, useState } from 'react';
import Head from 'next/head';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Shield,
  UserPlus,
  SlidersHorizontal,
  Trash2,
  Search,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Crown,
  Lock,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { withAdminAuth } from '@/lib/adminAuth';
import { AdminLayout } from '@/layouts/AdminLayout';
import {
  deletePlatformAdmin,
  getPlatformAdmins,
  updatePlatformAdmin,
  type PlatformAdminRecord,
} from '@/services/admin.service';
import { useAdminMe } from '@/hooks/useAdminMe';
import { PlatformAdminModal } from '@/components/admin/PlatformAdminModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  PERMISSION_LABELS,
  ROLE_LABELS,
  type PlatformRole,
} from '@/config/platformPermissions';
import { formatDate, formatNumber } from '@/utils/formatters';

export default function AdminPlatformAdminsPage() {
  const queryClient = useQueryClient();
  const { admin: currentAdmin } = useAdminMe();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | PlatformRole>('all');
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    target: PlatformAdminRecord | null;
  }>({ open: false, mode: 'create', target: null });
  const [removingAdmin, setRemovingAdmin] = useState<PlatformAdminRecord | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-platform-admins'],
    queryFn: getPlatformAdmins,
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      updatePlatformAdmin(userId, { isActive }),
    onSuccess: (_res, vars) => {
      toast.success(vars.isActive ? 'تم تفعيل صلاحيات المسؤول.' : 'تم إيقاف صلاحيات المسؤول مؤقتاً.');
      queryClient.invalidateQueries({ queryKey: ['admin-platform-admins'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error?.message ||
          err?.response?.data?.message ||
          'تعذّر تحديث حالة المسؤول.'
      );
    },
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => deletePlatformAdmin(userId),
    onSuccess: () => {
      toast.success('تمت إزالة المسؤول من لوحة تحكم المنصة.');
      setRemovingAdmin(null);
      queryClient.invalidateQueries({ queryKey: ['admin-platform-admins'] });
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.error?.message ||
          err?.response?.data?.message ||
          'تعذّر إزالة المسؤول.'
      );
    },
  });

  const admins = useMemo(() => data?.data ?? [], [data?.data]);

  const filteredAdmins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter((item) => {
      if (roleFilter !== 'all' && item.role !== roleFilter) return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) || item.email.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [admins, search, roleFilter]);

  const stats = useMemo(() => {
    const total = admins.length;
    const active = admins.filter((a) => a.isActive && a.userStatus === 'active').length;
    const superAdmins = admins.filter((a) => a.role === 'super_admin').length;
    return { total, active, superAdmins };
  }, [admins]);

  const canManageRow = (row: PlatformAdminRecord): boolean => {
    if (!currentAdmin) return false;
    if (row.isOwner) return false;
    if (row.userId === currentAdmin.id) return false;
    if (row.role === 'super_admin' && currentAdmin.role !== 'super_admin') return false;
    return true;
  };

  return (
    <AdminLayout requiredPermission="admins.manage">
      <Head>
        <title>مسؤولو المنصة - لوحة تحكم المنصة | Enterplan</title>
      </Head>

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
              <ShieldCheck className="text-brand-blue" size={26} />
              <span>مسؤولو المنصة</span>
            </h1>
            <p className="text-gray-500 mt-1 text-sm">
              إضافة مسؤولين جدد للعمل على تطوير المنصة وإدارة صلاحياتهم مع التحقق المباشر على مستوى النظام
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setModalState({ open: true, mode: 'create', target: null })}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold"
          >
            <UserPlus size={17} />
            <span>إضافة مسؤول جديد</span>
          </Button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">إجمالي المسؤولين</p>
              <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">
                {formatNumber(stats.total)}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-brand-blue-light text-brand-blue flex items-center justify-center">
              <ShieldCheck size={22} />
            </div>
          </Card>

          <Card className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">المسؤولون النشطون</p>
              <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
                {formatNumber(stats.active)}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 size={22} />
            </div>
          </Card>

          <Card className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">المسؤولون الأعلى</p>
              <p className="text-2xl font-bold text-brand-navy mt-1 tabular-nums">
                {formatNumber(stats.superAdmins)}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-brand-navy flex items-center justify-center">
              <Crown size={22} />
            </div>
          </Card>
        </div>

        {/* Filter Bar */}
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو البريد الإلكتروني..."
              className="w-full pr-9 pl-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-blue/20 focus:border-brand-blue"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { value: 'all', label: 'الكل' },
                { value: 'super_admin', label: 'مسؤول أعلى' },
                { value: 'admin', label: 'مسؤول مخصّص' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setRoleFilter(tab.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  roleFilter === tab.value
                    ? 'bg-brand-blue text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </Card>

        {/* Admins Table */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-gray-50 text-gray-700 whitespace-nowrap">
                <tr>
                  <th className="px-6 py-4 font-semibold">المسؤول</th>
                  <th className="px-6 py-4 font-semibold">الدور</th>
                  <th className="px-6 py-4 font-semibold">الصلاحيات</th>
                  <th className="px-6 py-4 font-semibold">الحالة</th>
                  <th className="px-6 py-4 font-semibold">الإضافة</th>
                  <th className="px-6 py-4 font-semibold">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-10 text-gray-500">
                      جارٍ تحميل قائمة مسؤولي المنصة...
                    </td>
                  </tr>
                ) : filteredAdmins.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-10 text-gray-500">
                      {admins.length === 0
                        ? 'لم تتم إضافة مسؤولين بعد. اضغط «إضافة مسؤول جديد» للبدء.'
                        : 'لا توجد نتائج مطابقة للبحث.'}
                    </td>
                  </tr>
                ) : (
                  filteredAdmins.map((row) => {
                    const isSelf = row.userId === currentAdmin?.id;
                    const manageable = canManageRow(row);
                    const previewPerms = row.permissions.slice(0, 3);
                    const extraCount = Math.max(0, row.permissions.length - previewPerms.length);

                    return (
                      <tr key={row.userId} className="hover:bg-gray-50/80 transition-colors align-top">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-gray-900">{row.name}</span>
                            {isSelf && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-blue-light text-brand-blue border border-brand-blue-border">
                                أنت
                              </span>
                            )}
                            {row.isOwner && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Crown size={10} />
                                مالك المنصة
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5" data-clarity-mask="true">
                            {row.email}
                          </p>
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          {row.role === 'super_admin' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-brand-navy text-white">
                              <ShieldCheck size={13} className="text-sky-300" />
                              {ROLE_LABELS.super_admin}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                              <Shield size={13} />
                              {ROLE_LABELS.admin}
                            </span>
                          )}
                        </td>

                        <td className="px-6 py-4 max-w-sm">
                          {row.role === 'super_admin' ? (
                            <span className="text-xs font-medium text-gray-600">
                              كامل صلاحيات المنصة
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {previewPerms.map((p) => (
                                <span
                                  key={p}
                                  className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/80"
                                >
                                  {PERMISSION_LABELS[p] ?? p}
                                </span>
                              ))}
                              {extraCount > 0 && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-blue-light text-brand-blue">
                                  +{extraCount} أخرى
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          {row.userStatus !== 'active' ? (
                            <Badge variant="danger">حساب المستخدم موقوف</Badge>
                          ) : row.isActive ? (
                            <Badge variant="success">نشط</Badge>
                          ) : (
                            <Badge variant="warning">موقوف مؤقتاً</Badge>
                          )}
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                          <div>{formatDate(row.createdAt)}</div>
                          {row.addedBy && (
                            <div className="text-[11px] text-gray-400 mt-0.5">
                              بواسطة: {row.addedBy}
                            </div>
                          )}
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          {manageable ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setModalState({ open: true, mode: 'edit', target: row })
                                }
                                title="تعديل الصلاحيات"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-blue bg-brand-blue-light/60 hover:bg-brand-blue-light transition-colors"
                              >
                                <SlidersHorizontal size={13} />
                                <span>الصلاحيات</span>
                              </button>

                              <button
                                type="button"
                                disabled={toggleActiveMutation.isPending}
                                onClick={() =>
                                  toggleActiveMutation.mutate({
                                    userId: row.userId,
                                    isActive: !row.isActive,
                                  })
                                }
                                title={row.isActive ? 'إيقاف مؤقت' : 'تفعيل'}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                                  row.isActive
                                    ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                                    : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                }`}
                              >
                                {row.isActive ? (
                                  <>
                                    <PauseCircle size={13} />
                                    <span>إيقاف</span>
                                  </>
                                ) : (
                                  <>
                                    <PlayCircle size={13} />
                                    <span>تفعيل</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => setRemovingAdmin(row)}
                                title="إزالة من مسؤولي المنصة"
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                                aria-label={`إزالة ${row.name}`}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                              <Lock size={12} />
                              <span>{isSelf ? 'حسابك الحالي' : 'محمي'}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* System-level Enforcement Note */}
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
          <Lock size={16} className="text-brand-blue shrink-0 mt-0.5" />
          <p>
            <strong className="text-slate-800">التحقق على مستوى النظام:</strong> يتم التحقق من صلاحيات كل مسؤول من قاعدة البيانات مع كل طلب إلى الخادم. يسري أي تعديل أو إيقاف أو إزالة للصلاحيات فوراً، وتُسجَّل جميع العمليات في سجل النشاطات.
          </p>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {currentAdmin && (
        <PlatformAdminModal
          isOpen={modalState.open}
          mode={modalState.mode}
          target={modalState.target}
          currentAdmin={currentAdmin}
          onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['admin-platform-admins'] });
          }}
        />
      )}

      {/* Confirm Removal Dialog */}
      <ConfirmDialog
        open={Boolean(removingAdmin)}
        variant="danger"
        title="إزالة مسؤول من المنصة"
        message={
          removingAdmin
            ? `هل أنت متأكد من سحب صلاحيات لوحة تحكم المنصة من «${removingAdmin.name}» (${removingAdmin.email})؟`
            : ''
        }
        subMessage="سيتم إلغاء وصوله للوحة تحكم المنصة فوراً، بينما سيبقى حسابه الشخصي ومساحات عمله كما هي."
        confirmLabel={removeMutation.isPending ? 'جارٍ الإزالة...' : 'إزالة المسؤول'}
        cancelLabel="إلغاء"
        onConfirm={() => {
          if (removingAdmin && !removeMutation.isPending) {
            removeMutation.mutate(removingAdmin.userId);
          }
        }}
        onCancel={() => {
          if (!removeMutation.isPending) setRemovingAdmin(null);
        }}
      />
    </AdminLayout>
  );
}

export const getServerSideProps = withAdminAuth();
