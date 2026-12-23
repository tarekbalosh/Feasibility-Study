import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { EnterplanLogo } from '@/components/brand/EnterplanLogo';

const ADMIN_SIDEBAR_COLLAPSED_KEY = 'admin_sidebar_collapsed';

const NAVIGATION = [
  { name: 'نظرة عامة', href: '/admin/dashboard', icon: LayoutDashboard, exact: true },
  { name: 'المستخدمين', href: '/admin/users', icon: Users, exact: false },
  { name: 'مساحات العمل', href: '/admin/workspaces', icon: Briefcase, exact: false },
  { name: 'المشاريع', href: '/admin/projects', icon: FolderGit2, exact: false },
  { name: 'الأدوات', href: '/admin/tools', icon: Wrench, exact: false },
  { name: 'سجل الأدوات', href: '/admin/tool-runs', icon: History, exact: false },
  { name: 'المدفوعات', href: '/admin/payments', icon: CreditCard, exact: false },
  { name: 'حدود الاستخدام', href: '/admin/limits', icon: Shield, exact: false },
  { name: 'ملاحظات العملاء', href: '/admin/feedback', icon: MessageSquareHeart, exact: false },
  { name: 'سجل النشاطات', href: '/admin/logs', icon: Activity, exact: false },
];

export const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(ADMIN_SIDEBAR_COLLAPSED_KEY);
      if (saved === 'true') setIsSidebarCollapsed(true);
    } catch {
      // تجاهل أخطاء التخزين
    }
  }, []);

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

  const isNavActive = (item: (typeof NAVIGATION)[number]) =>
    item.exact ? router.pathname === item.href : router.pathname.startsWith(item.href);

  const activeItem = NAVIGATION.find(isNavActive);

  const renderNavLinks = (onItemClick?: () => void) => (
    <nav className="space-y-1" aria-label="شريط تنقل لوحة الإدارة">
      {NAVIGATION.map((item) => {
        const isActive = isNavActive(item);
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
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
      })}
    </nav>
  );

  const renderSidebarFooter = (onItemClick?: () => void) => (
    <div className="p-3 border-t border-line space-y-1">
      <Link
        href={user ? '/dashboard/Overview' : '/'}
        onClick={onItemClick}
        className="flex items-center justify-between gap-2 px-3 py-2.5 w-full rounded-lg text-brand-blue hover:bg-brand-blue-light transition-colors font-semibold text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
      >
        <span className="truncate">الانتقال إلى لوحة القيادة</span>
        <ArrowUpLeft size={17} className="shrink-0" />
      </Link>
      <button
        type="button"
        onClick={handleLogout}
        className="flex items-center gap-3 px-3 py-2.5 w-full rounded-lg text-red-600 hover:bg-danger-light hover:text-red-700 transition-colors font-medium text-[15px]"
      >
        <LogOut size={18} />
        تسجيل الخروج
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas flex" dir="rtl">
      {/* Desktop Sidebar — مطابق لتصميم مساحة العمل */}
      <aside
        className={`hidden md:flex flex-col w-64 bg-surface border-l border-line fixed right-0 top-0 h-full z-30 transition-transform duration-200 ease-in-out ${
          isSidebarCollapsed ? 'translate-x-full pointer-events-none' : 'translate-x-0'
        }`}
        aria-hidden={isSidebarCollapsed}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-line gap-2">
          <Link
            href="/admin/dashboard"
            aria-label="Enterplan — لوحة الإدارة"
            className="flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 min-w-0"
          >
            <EnterplanLogo size={26} />
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border shrink-0">
              الإدارة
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

      {/* Mobile Slide-over Drawer — مطابق لقائمة الجوال في مساحة العمل */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex" dir="rtl">
          <div
            className="fixed inset-0 bg-brand-navy/40 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />

          <aside className="relative mr-0 w-72 max-w-[85vw] bg-surface h-full shadow-xl border-l border-line flex flex-col z-10 animate-in slide-in-from-right duration-200">
            <div className="h-16 px-5 border-b border-line flex items-center justify-between gap-2">
              <Link
                href="/admin/dashboard"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Enterplan — لوحة الإدارة"
                className="flex items-center gap-2 min-w-0"
              >
                <EnterplanLogo size={24} />
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border shrink-0">
                  الإدارة
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 text-ink-secondary hover:bg-surface-subtle hover:text-ink rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
                aria-label="إغلاق القائمة"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 px-3 py-4 overflow-y-auto">
              {renderNavLinks(() => setIsMobileMenuOpen(false))}
            </div>

            {renderSidebarFooter(() => setIsMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 w-full overflow-x-clip min-h-screen flex flex-col transition-[margin] duration-200 ease-in-out ${
          isSidebarCollapsed ? 'md:mr-0' : 'md:mr-64'
        }`}
      >
        {/* Header — مطابق لترويسة مساحة العمل */}
        <header className="bg-surface/90 backdrop-blur-md border-b border-line sticky top-0 z-40 px-4 md:px-8 h-16 flex items-center justify-between gap-2">
          {/* زر إعادة فتح القائمة الجانبية عند طيها */}
          {isSidebarCollapsed && (
            <div className="hidden md:flex items-center gap-2.5 shrink-0">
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
                href="/admin/dashboard"
                aria-label="Enterplan — لوحة الإدارة"
                className="flex items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              >
                <EnterplanLogo size={24} />
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border">
                  الإدارة
                </span>
              </Link>
            </div>
          )}

          {/* شعار الجوال */}
          <div className="md:hidden flex items-center gap-2 min-w-0">
            <Link
              href="/admin/dashboard"
              className="flex items-center shrink-0"
              aria-label="Enterplan — لوحة الإدارة"
            >
              <EnterplanLogo variant="mark" size={26} />
            </Link>
            <span className="text-line-strong" aria-hidden="true">|</span>
            <span className="text-xs font-semibold text-brand-blue truncate leading-tight">
              لوحة الإدارة
            </span>
          </div>

          <div className="flex-1" />

          <div className="flex items-center gap-2 sm:gap-3 justify-end shrink-0">
            <Link
              href={user ? '/dashboard/Overview' : '/'}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-brand-blue-light hover:bg-brand-blue text-brand-blue hover:text-white border border-brand-blue/25 hover:border-brand-blue text-xs font-bold transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
            >
              <span className="hidden sm:inline">الانتقال إلى لوحة القيادة</span>
              <span className="sm:hidden">لوحة القيادة</span>
              <ArrowUpLeft size={15} />
            </Link>

            <div className="flex items-center gap-2.5 bg-surface px-2.5 sm:px-3 py-1.5 rounded-full border border-line">
              <div className="w-7 h-7 rounded-full bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center shrink-0">
                <UserIcon size={15} />
              </div>
              <span className="font-semibold text-xs sm:text-sm text-ink hidden sm:block max-w-[160px] truncate">
                {user?.name || 'مدير النظام'}
              </span>
            </div>

            <button
              type="button"
              className="md:hidden p-2 text-ink-secondary hover:bg-surface-subtle hover:text-ink rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label={isMobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            >
              {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-4 md:p-8 animate-in fade-in duration-500 max-w-7xl mx-auto w-full">
          {/* مسار التنقل (Breadcrumb) مطابق لمساحة العمل */}
          <nav
            aria-label="مسار التنقل"
            className="mb-5 flex items-center gap-1.5 text-xs text-ink-secondary"
          >
            <Link
              href="/admin/dashboard"
              className="inline-flex items-center gap-1 hover:text-brand-blue transition-colors font-medium"
            >
              <FileText size={13} className="text-ink-muted" />
              <span>لوحة الإدارة</span>
            </Link>
            {activeItem && activeItem.href !== '/admin/dashboard' && (
              <>
                <ChevronLeft size={13} className="text-ink-muted" />
                <span className="text-ink font-semibold">{activeItem.name}</span>
              </>
            )}
          </nav>

          {children}
        </div>
      </main>
    </div>
  );
};
