import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation } from '@tanstack/react-query';
import {
  X,
  UserPlus,
  SlidersHorizontal,
  ShieldCheck,
  Shield,
  Mail,
  Check,
  CheckCheck,
  Lock,
  Loader2,
  AlertCircle,
  Wrench,
  Headphones,
  Eye,
  RotateCcw,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  DEPENDENT_PERMISSIONS,
  IMPLIED_PERMISSIONS,
  PERMISSION_GROUPS,
  PLATFORM_PERMISSIONS,
  type PlatformPermission,
  type PlatformRole,
} from '@/config/platformPermissions';
import {
  createPlatformAdmin,
  updatePlatformAdmin,
  type AdminMe,
  type PlatformAdminRecord,
} from '@/services/admin.service';

interface PlatformAdminModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  target?: PlatformAdminRecord | null;
  currentAdmin: AdminMe;
  onClose: () => void;
  onSuccess: () => void;
}

const PRESETS: {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  permissions: PlatformPermission[];
}[] = [
  {
    id: 'dev',
    label: 'فريق التطوير والأدوات',
    description: 'الأدوات، سجل الأدوات، الملاحظات، سجل النشاطات، والنظرة العامة',
    icon: Wrench,
    permissions: [
      'overview.view',
      'tools.view',
      'tools.manage',
      'tool_runs.view',
      'feedback.view',
      'logs.view',
    ],
  },
  {
    id: 'support',
    label: 'دعم ومتابعة العملاء',
    description: 'المستخدمون، مساحات العمل، المشاريع، وإدارة ملاحظات العملاء',
    icon: Headphones,
    permissions: [
      'overview.view',
      'users.view',
      'workspaces.view',
      'projects.view',
      'feedback.view',
      'feedback.manage',
    ],
  },
  {
    id: 'viewer',
    label: 'عرض فقط',
    description: 'استعراض جميع أقسام المنصة دون صلاحية تعديل أو إدارة',
    icon: Eye,
    permissions: [
      'overview.view',
      'users.view',
      'workspaces.view',
      'projects.view',
      'tools.view',
      'tool_runs.view',
      'payments.view',
      'limits.view',
      'feedback.view',
      'logs.view',
    ],
  },
];

export const PlatformAdminModal: React.FC<PlatformAdminModalProps> = ({
  isOpen,
  mode,
  target,
  currentAdmin,
  onClose,
  onSuccess,
}) => {
  const [isMounted, setIsMounted] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<PlatformRole>('admin');
  const [permissions, setPermissions] = useState<PlatformPermission[]>([
    'overview.view',
    'tools.view',
    'feedback.view',
  ]);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  const isSuperActor = currentAdmin.role === 'super_admin';

  const grantablePermissions = useMemo<PlatformPermission[]>(() => {
    if (isSuperActor) return [...PLATFORM_PERMISSIONS];
    return PLATFORM_PERMISSIONS.filter((p) => currentAdmin.permissions.includes(p));
  }, [isSuperActor, currentAdmin.permissions]);

  const grantableSet = useMemo(() => new Set(grantablePermissions), [grantablePermissions]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setEmailError(null);
    setErrorMsg(null);
    if (mode === 'edit' && target) {
      setEmail(target.email);
      setRole(target.role);
      setPermissions(
        target.role === 'super_admin'
          ? [...grantablePermissions]
          : target.permissions.filter((p) => PLATFORM_PERMISSIONS.includes(p))
      );
    } else {
      setEmail('');
      setRole('admin');
      const defaults: PlatformPermission[] = ['overview.view', 'tools.view', 'feedback.view'].filter(
        (p): p is PlatformPermission => grantableSet.has(p as PlatformPermission)
      );
      setPermissions(defaults.length > 0 ? defaults : grantablePermissions.slice(0, 1));
    }
  }, [isOpen, mode, target, grantablePermissions, grantableSet]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saveMutation.isPending) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payloadPermissions = role === 'super_admin' ? [] : permissions;
      if (mode === 'create') {
        return createPlatformAdmin({
          email: email.trim().toLowerCase(),
          role,
          permissions: payloadPermissions,
        });
      }
      if (!target) throw new Error('المسؤول غير محدد.');
      return updatePlatformAdmin(target.userId, {
        role,
        permissions: payloadPermissions,
      });
    },
    onSuccess: (res) => {
      toast.success(
        res?.message ||
          (mode === 'create' ? 'تمت إضافة المسؤول بنجاح.' : 'تم تحديث صلاحيات المسؤول.')
      );
      onSuccess();
      onClose();
    },
    onError: (err: any) => {
      const status = err?.response?.status;
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        'تعذّر حفظ التغييرات. تأكد من صحة البيانات وصلاحياتك.';
      if (mode === 'create' && (status === 404 || status === 409 || msg.includes('البريد') || msg.includes('الحساب'))) {
        setEmailError(msg);
        emailInputRef.current?.focus();
      } else {
        setErrorMsg(msg);
      }
    },
  });

  const togglePermission = (perm: PlatformPermission) => {
    if (!grantableSet.has(perm)) return;
    setErrorMsg(null);
    setPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(perm)) {
        next.delete(perm);
        DEPENDENT_PERMISSIONS[perm]?.forEach((dep) => next.delete(dep));
      } else {
        next.add(perm);
        IMPLIED_PERMISSIONS[perm]?.forEach((imp) => {
          if (grantableSet.has(imp)) next.add(imp);
        });
      }
      return PLATFORM_PERMISSIONS.filter((p) => next.has(p));
    });
  };

  const toggleGroup = (groupKeys: PlatformPermission[]) => {
    const allowed = groupKeys.filter((k) => grantableSet.has(k));
    if (allowed.length === 0) return;
    setErrorMsg(null);
    const allSelected = allowed.every((k) => permissions.includes(k));
    setPermissions((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        allowed.forEach((k) => {
          next.delete(k);
          DEPENDENT_PERMISSIONS[k]?.forEach((dep) => next.delete(dep));
        });
      } else {
        allowed.forEach((k) => {
          next.add(k);
          IMPLIED_PERMISSIONS[k]?.forEach((imp) => {
            if (grantableSet.has(imp)) next.add(imp);
          });
        });
      }
      return PLATFORM_PERMISSIONS.filter((p) => next.has(p));
    });
  };

  const applyPreset = (presetPerms: PlatformPermission[]) => {
    setErrorMsg(null);
    const next = new Set<PlatformPermission>();
    for (const p of presetPerms) {
      if (!grantableSet.has(p)) continue;
      next.add(p);
      IMPLIED_PERMISSIONS[p]?.forEach((imp) => {
        if (grantableSet.has(imp)) next.add(imp);
      });
    }
    setPermissions(PLATFORM_PERMISSIONS.filter((p) => next.has(p)));
  };

  const isPresetActive = (presetPerms: PlatformPermission[]) => {
    const normalized = new Set<PlatformPermission>();
    for (const p of presetPerms) {
      if (!grantableSet.has(p)) continue;
      normalized.add(p);
      IMPLIED_PERMISSIONS[p]?.forEach((imp) => {
        if (grantableSet.has(imp)) normalized.add(imp);
      });
    }
    if (normalized.size === 0 || normalized.size !== permissions.length) return false;
    return permissions.every((p) => normalized.has(p));
  };

  const isAllSelected =
    grantablePermissions.length > 0 &&
    grantablePermissions.every((p) => permissions.includes(p));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setErrorMsg(null);

    if (mode === 'create') {
      const trimmed = email.trim();
      if (!trimmed) {
        setEmailError('يرجى إدخال البريد الإلكتروني للحساب.');
        emailInputRef.current?.focus();
        emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        setEmailError('يرجى إدخال بريد إلكتروني صالح.');
        emailInputRef.current?.focus();
        emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    if (role === 'admin' && permissions.length === 0) {
      setErrorMsg('اختر صلاحية واحدة على الأقل للمسؤول.');
      return;
    }

    saveMutation.mutate();
  };

  if (!isMounted || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-admin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saveMutation.isPending) onClose();
      }}
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl shadow-[0_24px_60px_-15px_rgba(15,23,42,0.28)] border border-slate-200 max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header ثابت */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center shrink-0">
              {mode === 'create' ? <UserPlus size={20} /> : <SlidersHorizontal size={20} />}
            </div>
            <div className="min-w-0">
              <h2
                id="platform-admin-modal-title"
                className="text-base font-bold text-slate-900 truncate"
              >
                {mode === 'create'
                  ? 'إضافة مسؤول جديد للمنصة'
                  : 'إدارة دور وصلاحيات المسؤول'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'create'
                  ? 'امنح عضو فريقك صلاحية الوصول إلى لوحة إدارة المنصة للمساهمة في تطويرها.'
                  : 'يتم تطبيق التغييرات فوراً على مستوى النظام وفي كل طلب.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saveMutation.isPending}
            aria-label="إغلاق النافذة"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* محتوى قابل للتمرير عند الشاشات الصغيرة فقط، وظاهر بالكامل على سطح المكتب */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* 1. البريد الإلكتروني للحساب في سطر مستقل بالأعلى */}
          {mode === 'create' ? (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="platform-admin-email"
                  className="text-xs font-bold text-slate-800"
                >
                  البريد الإلكتروني للحساب
                </label>
                {emailError && (
                  <span
                    role="alert"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"
                  >
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{emailError}</span>
                  </span>
                )}
              </div>
              <div className="relative">
                <Mail
                  size={16}
                  className={`absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors ${
                    emailError ? 'text-red-500' : 'text-slate-400'
                  }`}
                />
                <input
                  ref={emailInputRef}
                  id="platform-admin-email"
                  type="email"
                  dir="ltr"
                  aria-invalid={Boolean(emailError)}
                  placeholder="member@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError(null);
                    setErrorMsg(null);
                  }}
                  className={`w-full pr-10 pl-3.5 py-2.5 text-sm text-left rounded-xl border focus:outline-none focus:ring-2 transition-colors ${
                    emailError
                      ? 'border-red-500 bg-red-50/40 focus:border-red-500 focus:ring-red-500/20'
                      : 'border-slate-200 focus:border-brand-blue focus:ring-brand-blue/25'
                  }`}
                />
              </div>
              {!emailError && (
                <p className="text-[11px] text-slate-500 mt-1">
                  يجب أن يكون للشخص حساب مسجّل ونشط مسبقاً في المنصة.
                </p>
              )}
            </div>
          ) : target ? (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">{target.name}</p>
                <p className="text-xs text-slate-500 truncate" dir="ltr" data-clarity-mask="true">
                  {target.email}
                </p>
              </div>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                  target.isActive
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {target.isActive ? 'نشط' : 'موقوف مؤقتاً'}
              </span>
            </div>
          ) : null}

          {/* 2. مستوى الدور في المنصة */}
          <div>
            <span className="block text-xs font-bold text-slate-800 mb-1.5">
              مستوى الدور في المنصة
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setRole('admin');
                  setErrorMsg(null);
                }}
                className={`text-right px-3.5 py-2.5 rounded-xl border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                  role === 'admin'
                    ? 'border-brand-blue bg-brand-blue-light/50 ring-2 ring-brand-blue/15'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                    <Shield size={15} className="text-brand-blue shrink-0" />
                    <span>مسؤول بصلاحيات مخصّصة</span>
                  </span>
                  {role === 'admin' && (
                    <span className="w-4 h-4 rounded-full bg-brand-blue text-white flex items-center justify-center shrink-0">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  يقتصر وصوله على الصلاحيات المحددة أدناه.
                </p>
              </button>

              <button
                type="button"
                disabled={!isSuperActor}
                onClick={() => {
                  if (!isSuperActor) return;
                  setRole('super_admin');
                  setErrorMsg(null);
                }}
                className={`text-right px-3.5 py-2.5 rounded-xl border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                  !isSuperActor
                    ? 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                    : role === 'super_admin'
                      ? 'border-brand-blue bg-brand-blue-light/50 ring-2 ring-brand-blue/15'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
                    <ShieldCheck size={15} className="text-brand-blue shrink-0" />
                    <span>مسؤول أعلى</span>
                  </span>
                  {!isSuperActor ? (
                    <Lock size={13} className="text-slate-400 shrink-0" />
                  ) : role === 'super_admin' ? (
                    <span className="w-4 h-4 rounded-full bg-brand-blue text-white flex items-center justify-center shrink-0">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                  {isSuperActor
                    ? 'كامل الصلاحيات بما في ذلك إدارة المسؤولين.'
                    : 'متاح للمسؤولين الأعلى فقط.'}
                </p>
              </button>
            </div>
          </div>

          {/* 3. الصلاحيات الممنوحة + شريط القوالب الجاهزة */}
          {role === 'admin' ? (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    الصلاحيات الممنوحة
                  </span>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-brand-blue-light text-brand-blue border border-brand-blue-border">
                    {permissions.length} من {grantablePermissions.length}
                  </span>
                </div>
              </div>

              {/* شريط القوالب السريعة وأوامر التحديد — بهوية Enterplan */}
              <div className="rounded-xl bg-surface-subtle/80 border border-line px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-ink-secondary ml-1">
                    <Sparkles size={13} className="text-brand-blue" />
                    <span>قوالب سريعة:</span>
                  </span>

                  {PRESETS.map((preset) => {
                    const PresetIcon = preset.icon;
                    const active = isPresetActive(preset.permissions);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.description}
                        onClick={() => applyPreset(preset.permissions)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                          active
                            ? 'bg-brand-blue-light text-brand-blue border-brand-blue/40 shadow-xs'
                            : 'bg-white text-ink border-line hover:border-brand-blue/35 hover:text-brand-blue hover:bg-brand-blue-light/30'
                        }`}
                      >
                        <PresetIcon
                          size={13}
                          className={active ? 'text-brand-blue' : 'text-ink-muted'}
                        />
                        <span>{preset.label}</span>
                        {active && <Check size={12} strokeWidth={2.75} className="text-brand-blue" />}
                      </button>
                    );
                  })}
                </div>

                {/* فاصل بصري + أوامر التحديد العام */}
                <div className="flex items-center gap-1.5 mr-auto sm:mr-0">
                  <button
                    type="button"
                    onClick={() => applyPreset(grantablePermissions)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                      isAllSelected
                        ? 'bg-brand-blue text-white border-brand-blue shadow-xs'
                        : 'bg-brand-blue-light/70 hover:bg-brand-blue text-brand-blue hover:text-white border-brand-blue-border hover:border-brand-blue'
                    }`}
                  >
                    <CheckCheck size={14} />
                    <span>تحديد الكل</span>
                  </button>
                  <button
                    type="button"
                    disabled={permissions.length === 0}
                    onClick={() => setPermissions([])}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-line bg-white text-ink-secondary hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-all disabled:opacity-45 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
                  >
                    <RotateCcw size={12} />
                    <span>مسح</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {PERMISSION_GROUPS.map((group, idx) => {
                  const groupKeys = group.items.map((i) => i.key);
                  const allowedInGroup = groupKeys.filter((k) => grantableSet.has(k));
                  const selectedInGroup = groupKeys.filter((k) => permissions.includes(k));
                  const allGroupChecked =
                    allowedInGroup.length > 0 &&
                    allowedInGroup.every((k) => permissions.includes(k));
                  const isLastFullRow = idx === PERMISSION_GROUPS.length - 1;

                  return (
                    <div
                      key={group.title}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        selectedInGroup.length > 0
                          ? 'border-brand-blue/30 bg-brand-blue-light/15'
                          : 'border-slate-200/90 bg-slate-50/40'
                      } ${isLastFullRow ? 'sm:col-span-2 lg:col-span-3' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2 mb-2.5">
                        <h4 className="text-xs font-bold text-slate-800">
                          {group.title}
                        </h4>
                        {allowedInGroup.length > 1 && (
                          <button
                            type="button"
                            onClick={() => toggleGroup(groupKeys)}
                            className="text-[11px] font-semibold text-brand-blue hover:underline"
                          >
                            {allGroupChecked ? 'إلغاء الكل' : 'تحديد الكل'}
                          </button>
                        )}
                      </div>

                      <div
                        className={
                          isLastFullRow
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5'
                            : 'space-y-2'
                        }
                      >
                        {group.items.map((item) => {
                          const canGrant = grantableSet.has(item.key);
                          const checked = permissions.includes(item.key);
                          return (
                            <label
                              key={item.key}
                              title={!canGrant ? 'لا يمكنك منح صلاحية لا تملكها' : undefined}
                              className={`flex items-start gap-2.5 text-xs select-none ${
                                canGrant
                                  ? checked
                                    ? 'cursor-pointer text-slate-900'
                                    : 'cursor-pointer text-slate-600 hover:text-slate-900'
                                  : 'cursor-not-allowed text-slate-400'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canGrant}
                                onChange={() => togglePermission(item.key)}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-blue focus:ring-brand-blue/30 disabled:opacity-50"
                              />
                              <span className="leading-snug flex-1">
                                <span className={checked ? 'font-semibold block' : 'font-medium block'}>
                                  {item.label}
                                </span>
                                {item.hint && (
                                  <span className="text-[10px] text-slate-400 block mt-0.5">
                                    {item.hint}
                                  </span>
                                )}
                              </span>
                              {!canGrant && <Lock size={12} className="mt-0.5 text-slate-400 shrink-0" />}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-brand-blue-light/50 border border-brand-blue-border flex items-start gap-3">
              <ShieldCheck size={20} className="text-brand-blue shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900">صلاحيات كاملة للمنصة</p>
                <p className="mt-0.5">
                  سيحصل هذا الحساب على جميع الصلاحيات الحالية والمستقبلية في لوحة إدارة المنصة، بما في ذلك إضافة وإدارة بقية المسؤولين.
                </p>
              </div>
            </div>
          )}

          {/* رسالة الخطأ إن وجدت */}
          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer ثابت دائماً أسفل النافذة */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            {role === 'super_admin'
              ? 'صلاحيات كاملة على جميع أقسام المنصة'
              : `تم تحديد ${permissions.length} من أصل ${grantablePermissions.length} صلاحية`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saveMutation.isPending}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-brand-blue hover:bg-brand-blue-hover text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>جارٍ الحفظ...</span>
                </>
              ) : (
                <>
                  {mode === 'create' ? <UserPlus size={15} /> : <Check size={15} />}
                  <span>{mode === 'create' ? 'إضافة المسؤول' : 'حفظ الصلاحيات'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body
  );
};

export default PlatformAdminModal;
