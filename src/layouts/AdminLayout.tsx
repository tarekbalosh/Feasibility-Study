import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  FolderGit2,
  Wrench,
  CreditCard,
  Shield,
  ShieldCheck,
  Activity,
  MessageSquareHeart,
  LogOut,
  Menu,
  X,
  User as UserIcon,
  ArrowUpLeft,
  PanelRightClose,
  PanelRightOpen,
  ChevronLeft,
  History,
  FileText,
  Lock,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { EnterplanLogo } from '@/components/brand/EnterplanLogo';
import { useAdminMe } from '@/hooks/useAdminMe';
import {
  ROLE_LABELS,
  getFirstPermittedAdminPath,
  type PlatformPermission,
} from '@/config/platformPermissions';

const ADMIN_SIDEBAR_COLLAPSED_KEY = 'admin_sidebar_collapsed';

interface AdminNavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  exact: boolean;
  permission: PlatformPermission;
}

const NAVIGATION: AdminNavItem[] = [
  { name: 'نظرة عامة', href: '/admin/dashboard', icon: LayoutDashboard, exact: true, permission: 'overview.view' },
  { name: 'المستخدمين', href: '/admin/users', icon: Users, exact: false, permission: 'users.view' },
  { name: 'مساحات العمل', href: '/admin/workspaces', icon: Briefcase, exact: false, permission: 'workspaces.view' },
  { name: 'المشاريع', href: '/admin/projects', icon: FolderGit2, exact: false, permission: 'projects.view' },
  { name: 'الأدوات', href: '/admin/tools', icon: Wrench, exact: false, permission: 'tools.view' },
  { name: 'سجل الأدوات', href: '/admin/tool-runs', icon: History, exact: false, permission: 'tool_runs.view' },
  { name: 'المدفوعات', href: '/admin/payments', icon: CreditCard, exact: false, permission: 'payments.view' },
  { name: 'حدود الاستخدام', href: '/admin/limits', icon: Shield, exact: false, permission: 'limits.view' },
  { name: 'ملاحظات العملاء', href: '/admin/feedback', icon: MessageSquareHeart, exact: false, permission: 'feedback.view' },
  { name: 'سجل النشاطات', href: '/admin/logs', icon: Activity, exact: false, permission: 'logs.view' },
  { name: 'مسؤولو المنصة', href: '/admin/admins', icon: ShieldCheck, exact: false, permission: 'admins.manage' },
];

export const AdminLayout = ({
  children,
  requiredPermission,
}: {
  children: React.ReactNode;
  requiredPermission?: PlatformPermission;
}) => {
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { user } = useAuth();
  const { admin, isLoading: isMeLoading, isError: isMeError, isRevoked, hasPermission, refetch: refetchMe } = useAdminMe();
  const handledRevocationRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(ADMIN_SIDEBAR_COLLAPSED_KEY);
      if (saved === 'true') setIsSidebarCollapsed(true);
    } catch {
      // تجاهل أخطاء التخزين
    }
  }, []);

  // إذا أُبطلت صلاحيات المسؤول أو انتهت جلسته على الخادم، ننهي جلسة الإدارة فوراً
  useEffect(() => {
    if (!isRevoked || handledRevocationRef.current) return;
    handledRevocationRef.current = true;
    toast.error('انتهت جلسة الإدارة أو تم سحب صلاحياتك.');
    fetch('/api/admin/auth/logout', { method: 'POST' })
      .catch(() => {})
      .finally(() => {
        router.replace(user ? '/dashboard/Overview' : '/admin');
      });
  }, [isRevoked, router, user]);

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ADMIN_SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // تجاهل أخطاء التخزين
      }
      return next;
    });
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
      router.push('/admin');
    } catch (error) {
      console.error('Logout failed', error);
      router.push('/admin');
    }
  };

  const isNavActive = (item: AdminNavItem) =>
    item.exact ? router.pathname === item.href : router.pathname.startsWith(item.href);

  const activeItem = NAVIGATION.find(isNavActive);
  const effectivePermission = requiredPermission ?? activeItem?.permission;

  const visibleNavigation = useMemo(() => {
    if (!admin) return [];
    return NAVIGATION.filter((item) => hasPermission(item.permission));
  }, [admin, hasPermission]);

  const firstPermittedPath = useMemo(
    () => getFirstPermittedAdminPath(admin?.role, admin?.permissions),
    [admin?.role, admin?.permissions]
  );

  const isRouteDenied = Boolean(
    !isMeLoading && admin && effectivePermission && !hasPermission(effectivePermission)
  );

  // إذا وصل المسؤول إلى /admin/dashboard دون صلاحية overview.view ولديه أقسام أخرى مصرّح بها، وجّهه لأول قسم متاح
  useEffect(() => {
    if (
      isRouteDenied &&
      router.pathname === '/admin/dashboard' &&
      firstPermittedPath &&
      firstPermittedPath !== '/admin/dashboard'
    ) {
      router.replace(firstPermittedPath);
    }
  }, [isRouteDenied, router, firstPermittedPath]);

  // إغلاق قائمة الجوال عند التنقل أو الضغط على Esc أو التبديل لسطح المكتب
  useEffect(() => {
    const handleRouteChange = () => setIsMobileMenuOpen(false);
    router.events.on('routeChangeStart', handleRouteChange);
    return () => {
      router.events.off('routeChangeStart', handleRouteChange);
    };
  }, [router.events]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileMenuOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) setIsMobileMenuOpen(false);
    };

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [isMobileMenuOpen]);

  const homeHref = firstPermittedPath || '/admin/dashboard';
  const displayName = admin?.name || user?.name || 'مدير النظام';
  const roleLabel = admin ? ROLE_LABELS[admin.role] : null;

  const renderNavLinks = (onItemClick?: () => void) => (
    <nav className="space-y-1" aria-label="شريط تنقل لوحة الإدارة">
      {isMeLoading ? (
        <div className="space-y-2 px-2 py-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-9 rounded-lg bg-surface-subtle animate-pulse" />
          ))}
        </div>
      ) : (
        visibleNavigation.map((item) => {
          const isActive = isNavActive(item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onItemClick}
              aria-current={isActive ? 'page' : undefined}
              className={`nav-item justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                isActive ? 'nav-item-active' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.25 : 1.75}
                  className={isActive ? 'text-brand-blue shrink-0' : 'text-ink-secondary shrink-0'}
                />
                <span className="truncate">{item.name}</span>
              </div>
            </Link>
          );
        })
      )}
    </nav>
  );

  const renderSidebarFooter = (onItemClick?: () => void) => (
    <div className="p-3 border-t border-line space-y-1 shrink-0 bg-surface">
      <Link
        href={user ? '/dashboard/Overview' : '/'}
        onClick={onItemClick}
        className="flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] lg:min-h-0 w-full rounded-lg text-brand-blue hover:bg-brand-blue-light transition-colors font-semibold text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
      >
        <span className="truncate">الانتقال إلى مساحة العمل</span>
        <ArrowUpLeft size={17} className="shrink-0" />
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="flex items-center gap-3 px-3 py-2.5 min-h-[44px] lg:min-h-0 w-full rounded-lg text-red-600 hover:bg-danger-light hover:text-red-700 transition-colors font-medium text-[15px]"
      >
        <LogOut size={18} />
        تسجيل الخروج
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas flex overflow-x-clip" dir="rtl">
      {/* Desktop Sidebar — مطابق لتصميم مساحة العمل */}
      <aside
        className={`hidden lg:flex flex-col w-64 bg-surface border-e border-line fixed start-0 top-0 h-full z-30 transition-transform duration-200 ease-in-out ${
          isSidebarCollapsed ? 'translate-x-full pointer-events-none' : 'translate-x-0'
        }`}
        aria-hidden={isSidebarCollapsed}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-line gap-2">
          <Link
            href={homeHref}
            aria-label="Enterplan — لوحة تحكم المنصة"
            className="flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 min-w-0"
          >
            <EnterplanLogo size={26} />
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border shrink-0">
              المنصة
            </span>
          </Link>
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title="طي القائمة الجانبية"
            aria-label="طي القائمة الجانبية"
            className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 shrink-0"
          >
            <PanelRightClose size={18} />
          </button>
        </div>

        <div className="flex-1 px-3 py-4 overflow-y-auto">{renderNavLinks()}</div>

        {renderSidebarFooter()}
      </aside>

      {/* Mobile Slide-over Drawer (< 1024px) */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 motion-reduce:transition-none ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        dir="rtl"
        aria-hidden={!isMobileMenuOpen}
      >
        <div
          className="fixed inset-0 bg-brand-navy/45 backdrop-blur-[2px]"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />

        <aside
          id="mobile-admin-drawer"
          role="dialog"
          aria-modal={isMobileMenuOpen ? 'true' : undefined}
          aria-label="قائمة لوحة إدارة المنصة"
          className={`fixed top-0 start-0 z-10 w-[min(85vw,320px)] h-[100dvh] bg-surface shadow-2xl border-e border-line flex flex-col transition-transform duration-200 ease-out motion-reduce:transition-none ${
            isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="h-16 px-4 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <Link
              href={homeHref}
              onClick={() => setIsMobileMenuOpen(false)}
              aria-label="Enterplan — لوحة تحكم المنصة"
              className="flex items-center gap-2 min-w-0"
            >
              <EnterplanLogo size={24} />
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border shrink-0">
                المنصة
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-ink-secondary hover:bg-surface-subtle hover:text-ink rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 shrink-0"
              aria-label="إغلاق القائمة"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 min-h-0 px-3 py-4 overflow-y-auto overscroll-contain">
            {renderNavLinks(() => setIsMobileMenuOpen(false))}
          </div>

          {renderSidebarFooter(() => setIsMobileMenuOpen(false))}
        </aside>
      </div>

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 w-full overflow-x-clip min-h-screen flex flex-col transition-[margin] duration-200 ease-in-out ${
          isSidebarCollapsed ? 'lg:ms-0' : 'lg:ms-64'
        }`}
      >
        {/* Header — مطابق لترويسة مساحة العمل */}
        <header className="bg-surface/90 backdrop-blur-md border-b border-line sticky top-0 z-40 px-3 sm:px-4 lg:px-8 h-16 flex items-center justify-between gap-2">
          {/* زر إعادة فتح القائمة الجانبية عند طيها */}
          {isSidebarCollapsed && (
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title="فتح القائمة الجانبية"
                aria-label="فتح القائمة الجانبية"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-subtle text-ink-secondary hover:text-ink text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              >
                <PanelRightOpen size={18} />
                <span>القائمة</span>
              </button>
              <Link
                href={homeHref}
                aria-label="Enterplan — لوحة تحكم المنصة"
                className="flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              >
                <EnterplanLogo size={24} />
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border">
                  المنصة
                </span>
              </Link>
            </div>
          )}

          {/* شعار وزر القائمة في الجوال والأجهزة اللوحية (< 1024px) */}
          <div className="lg:hidden flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -ms-1.5 text-ink hover:bg-surface-subtle rounded-lg transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-admin-drawer"
              aria-label={isMobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <Link
              href={homeHref}
              className="flex items-center shrink-0"
              aria-label="Enterplan — لوحة تحكم المنصة"
            >
              <EnterplanLogo variant="mark" size={26} />
            </Link>
            <span className="text-line-strong shrink-0" aria-hidden="true">|</span>
            <span className="text-sm font-semibold text-brand-blue truncate min-w-0 flex-1 leading-tight">
              لوحة إدارة المنصة
            </span>
          </div>

          <div className="hidden lg:block flex-1" />

          <div className="flex items-center gap-2 sm:gap-3 justify-end shrink-0">
            <Link
              href={user ? '/dashboard/Overview' : '/'}
              className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-brand-blue-light hover:bg-brand-blue text-brand-blue hover:text-white border border-brand-blue/25 hover:border-brand-blue text-xs font-bold transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
            >
              <span>الانتقال إلى مساحة العمل</span>
              <ArrowUpLeft size={15} />
            </Link>

            <div className="flex items-center gap-2 bg-surface px-2.5 sm:px-3 py-1.5 rounded-full border border-line">
              <div className="w-7 h-7 rounded-full bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center shrink-0">
                <UserIcon size={15} />
              </div>
              <div className="hidden sm:flex items-center gap-1.5 max-w-[210px]">
                <span className="font-semibold text-xs sm:text-sm text-ink truncate">
                  {displayName}
                </span>
                {roleLabel && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                    {roleLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-3.5 sm:p-5 lg:p-8 animate-in fade-in duration-500 max-w-7xl mx-auto w-full min-w-0">
          {/* مسار التنقل (Breadcrumb) مطابق لمساحة العمل */}
          <nav
            aria-label="مسار التنقل"
            className="mb-5 flex items-center gap-1.5 text-xs text-ink-secondary"
          >
            <Link
              href={homeHref}
              className="inline-flex items-center gap-1 hover:text-brand-blue transition-colors font-medium"
            >
              <FileText size={13} className="text-ink-muted" />
              <span>لوحة إدارة المنصة</span>
            </Link>
            {activeItem && activeItem.href !== '/admin/dashboard' && (
              <>
                <ChevronLeft size={13} className="text-ink-muted" />
                <span className="text-ink font-semibold">{activeItem.name}</span>
              </>
            )}
          </nav>

          {isMeLoading ? (
            <div className="flex h-[50vh] flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 text-brand-blue animate-spin" />
              <p className="text-sm text-ink-secondary font-medium">جارٍ التحقق من الصلاحيات...</p>
            </div>
          ) : isMeError && !isRevoked ? (
            <div className="flex h-[55vh] flex-col items-center justify-center gap-4 text-center px-4">
              <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 border border-red-200 flex items-center justify-center">
                <Lock size={26} />
              </div>
              <div className="space-y-1 max-w-md">
                <h2 className="text-lg font-bold text-gray-900">
                  تعذّر التحقق من صلاحيات لوحة تحكم المنصة
                </h2>
                <p className="text-sm text-gray-500">
                  تأكد من تشغيل الخادم الخلفي وتطابق كلمة مرور الإدارة (`ADMIN_PASSWORD`) بين الواجهة والخادم، ثم أعد المحاولة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refetchMe()}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-blue hover:bg-brand-blue-hover px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors"
              >
                <span>إعادة المحاولة</span>
              </button>
            </div>
          ) : isRouteDenied ? (
            <div className="flex h-[55vh] flex-col items-center justify-center gap-4 text-center px-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
                <Lock size={26} />
              </div>
              <div className="space-y-1 max-w-md">
                <h2 className="text-lg font-bold text-gray-900">
                  ليس لديك صلاحية للوصول إلى هذا القسم
                </h2>
                <p className="text-sm text-gray-500">
                  حسابك لا يملك الصلاحية المطلوبة لعرض هذه الصفحة في لوحة تحكم المنصة. يمكنك التواصل مع المسؤول الأعلى لتعديل صلاحياتك.
                </p>
              </div>
              <Link
                href={visibleNavigation.length > 0 ? firstPermittedPath : (user ? '/dashboard/Overview' : '/')}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-blue hover:bg-brand-blue-hover px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors"
              >
                <span>{visibleNavigation.length > 0 ? 'العودة إلى الأقسام المتاحة' : 'العودة إلى مساحة العمل'}</span>
              </Link>
            </div>
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  );
};
