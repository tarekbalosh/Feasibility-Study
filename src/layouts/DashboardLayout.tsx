import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Loader2, LogOut, Menu, MessageSquareHeart, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import { EnterplanLogo } from '@/components/brand/EnterplanLogo';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { Breadcrumb } from '@/components/Breadcrumb';
import { UserProfileDropdown } from '@/components/dashboard/UserProfileDropdown';
import { SidebarNav } from '@/components/dashboard/SidebarNav';
import { FeedbackModal } from '@/components/dashboard/FeedbackModal';
import { PlatformAdminButton } from '@/components/dashboard/PlatformAdminButton';

const SIDEBAR_COLLAPSED_KEY = 'dashboard_sidebar_collapsed';

export const DashboardLayout = ({
  children,
  breadcrumbOverrides,
}: {
  children: React.ReactNode;
  breadcrumbOverrides?: Record<string, string>;
}) => {
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const { logout, isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const { workspace } = useWorkspace();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === 'true') setIsSidebarCollapsed(true);
    } catch {
      // تجاهل أخطاء التخزين
    }
  }, []);

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // تجاهل أخطاء التخزين
      }
      return next;
    });
  };

  useEffect(() => {
    if (isAuthLoading || !router.isReady) return;
    if (!isAuthenticated) {
      const returnTo = encodeURIComponent(router.asPath);
      router.replace(`/auth/register?mode=login&returnTo=${returnTo}`);
    }
  }, [isAuthLoading, isAuthenticated, router]);

  // إغلاق قائمة الجوال عند التنقل أو الضغط على Esc أو توسيع الشاشة لسطح المكتب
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

  const handleLogout = () => {
    logout();
  };

  if (isAuthLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center" dir="rtl">
        <div className="flex flex-col items-center gap-3 text-center px-4">
          <Loader2 className="w-8 h-8 text-brand-blue animate-spin" />
          <p className="text-sm text-ink-secondary font-medium">
            {isAuthLoading ? 'جارٍ التحقق من الجلسة...' : 'جارٍ تحويلك إلى تسجيل الدخول...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex overflow-x-clip" dir="rtl">

      {/* Desktop Sidebar (>= 1024px) */}
      <aside
        className={`hidden lg:flex flex-col w-64 bg-surface border-e border-line fixed start-0 top-0 h-full z-30 transition-transform duration-200 ease-in-out ${
          isSidebarCollapsed ? 'translate-x-full pointer-events-none' : 'translate-x-0'
        }`}
        aria-hidden={isSidebarCollapsed}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-line gap-2">
          <Link href="/dashboard/Overview" aria-label="Enterplan — لوحة القيادة" className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25">
            <EnterplanLogo size={26} />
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

        <div className="flex-1 px-3 py-4 overflow-y-auto">
          <SidebarNav />
        </div>

        <div className="p-3 border-t border-line space-y-1.5">
          <PlatformAdminButton variant="sidebar" />
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2.5 w-full rounded-lg text-red-600 hover:bg-danger-light hover:text-red-700 transition-colors font-medium text-[15px]"
          >
            <LogOut size={20} />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Mobile Slide-over Drawer (< 1024px — ينزلق من اليمين فوق المحتوى) */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 motion-reduce:transition-none ${
          isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        dir="rtl"
        aria-hidden={!isMobileMenuOpen}
      >
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-brand-navy/45 backdrop-blur-[2px]"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Drawer Panel */}
        <aside
          id="mobile-dashboard-drawer"
          role="dialog"
          aria-modal={isMobileMenuOpen ? 'true' : undefined}
          aria-label="القائمة الجانبية"
          className={`fixed top-0 start-0 z-10 w-[min(85vw,320px)] h-[100dvh] bg-surface shadow-2xl border-e border-line flex flex-col transition-transform duration-200 ease-out motion-reduce:transition-none ${
            isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="h-16 px-4 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <Link
              href="/dashboard/Overview"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-label="Enterplan — لوحة القيادة"
              className="flex items-center gap-2 min-w-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
            >
              <EnterplanLogo size={24} />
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
            <SidebarNav onItemClick={() => setIsMobileMenuOpen(false)} />
          </div>

          <div className="p-3 border-t border-line space-y-1.5 shrink-0 bg-surface">
            <PlatformAdminButton variant="sidebar" onBeforeNavigate={() => setIsMobileMenuOpen(false)} />
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                setIsFeedbackOpen(true);
              }}
              className="flex items-center gap-3 px-3 py-2.5 min-h-[44px] w-full rounded-lg text-brand-blue bg-brand-blue-light/70 hover:bg-brand-blue-light transition-colors font-semibold text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
            >
              <MessageSquareHeart size={18} className="shrink-0" />
              <span>الملاحظات ورأيك يهمنا</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMobileMenuOpen(false);
                handleLogout();
              }}
              className="flex items-center gap-3 px-3 py-2.5 min-h-[44px] w-full rounded-lg text-red-600 hover:bg-danger-light hover:text-red-700 transition-colors font-medium text-[15px]"
            >
              <LogOut size={18} className="shrink-0" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 w-full overflow-x-clip pb-8 lg:pb-0 min-h-screen flex flex-col transition-[margin] duration-200 ease-in-out ${
          isSidebarCollapsed ? 'lg:ms-0' : 'lg:ms-64'
        }`}
      >
        {/* Header */}
        <header className="bg-surface/90 backdrop-blur-md border-b border-line sticky top-0 z-40 px-3 sm:px-4 lg:px-8 h-16 flex items-center justify-between gap-2">
          {/* Desktop reopen sidebar button when collapsed */}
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
              <Link href="/dashboard/Overview" aria-label="Enterplan — لوحة القيادة" className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25">
                <EnterplanLogo size={24} />
              </Link>
            </div>
          )}

          {/* Mobile/Tablet (< 1024px) Start Side: Menu Button + Logo + Company Name */}
          <div className="lg:hidden flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -ms-1.5 text-ink hover:bg-surface-subtle rounded-lg transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-dashboard-drawer"
              aria-label={isMobileMenuOpen ? 'إغلاق القائمة' : 'فتح القائمة'}
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
            <Link
              href="/dashboard/Overview"
              className="flex items-center shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              aria-label="Enterplan — لوحة القيادة"
            >
              <EnterplanLogo variant="mark" size={26} />
            </Link>
            {workspace && (
              <>
                <span className="text-line-strong shrink-0" aria-hidden="true">|</span>
                <Link
                  href="/dashboard/Overview"
                  dir="auto"
                  title={`الانتقال إلى لوحة تحكم ${workspace.name}`}
                  className="text-sm font-semibold text-brand-blue hover:text-brand-blue-hover hover:underline transition-colors truncate min-w-0 flex-1 leading-tight text-start"
                >
                  {workspace.name}
                </Link>
              </>
            )}
          </div>

          <div className="hidden lg:block flex-1" /> {/* Desktop Spacer */}

          {/* End Side Actions */}
          <div className="flex items-center gap-2 sm:gap-3 justify-end shrink-0">
            <div className="hidden lg:flex items-center gap-3">
              <PlatformAdminButton variant="header" />
              <button
                type="button"
                onClick={() => setIsFeedbackOpen(true)}
                title="رأيك يهمنا"
                aria-label="رأيك يهمنا"
                className="feedback-cta-btn group relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-l from-indigo-50 via-brand-blue-light to-sky-50 hover:from-brand-blue hover:to-indigo-600 text-brand-blue hover:text-white border border-brand-blue/30 hover:border-brand-blue text-xs font-bold shadow-xs hover:shadow-md transition-all duration-200 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
              >
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-brand-blue group-hover:bg-white opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-blue group-hover:bg-white" />
                </span>
                <MessageSquareHeart
                  size={16}
                  className="shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
                />
                <span className="text-ink group-hover:text-white transition-colors">رأيك يهمنا</span>
              </button>
            </div>
            <UserProfileDropdown />
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-3.5 sm:p-5 lg:p-8 animate-in fade-in duration-500 max-w-7xl mx-auto w-full min-w-0">
          {/* Breadcrumb Navigation */}
          <Breadcrumb overrides={breadcrumbOverrides} inWorkspace />
          {children}
        </div>
      </main>

      <FeedbackModal
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />

    </div>
  );
};
