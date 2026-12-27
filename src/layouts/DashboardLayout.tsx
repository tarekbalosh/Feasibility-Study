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
    <div className="min-h-screen bg-canvas flex" dir="rtl">
      
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col w-64 bg-surface border-l border-line fixed right-0 top-0 h-full z-30 transition-transform duration-200 ease-in-out ${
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

      {/* Mobile Slide-over Drawer (القائمة الجانبية المنزلقة للجوال) */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex" dir="rtl">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-brand-navy/40 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer content */}
          <aside className="relative mr-0 w-72 max-w-[85vw] bg-surface h-full shadow-xl border-l border-line flex flex-col z-10 animate-in slide-in-from-right duration-200">
            <div className="h-16 px-5 border-b border-line flex items-center justify-between">
              <Link
                href="/dashboard/Overview"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Enterplan — لوحة القيادة"
              >
                <EnterplanLogo size={24} />
              </Link>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1.5 text-ink-secondary hover:bg-surface-subtle hover:text-ink rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
                aria-label="إغلاق القائمة"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 px-3 py-4 overflow-y-auto">
              <SidebarNav onItemClick={() => setIsMobileMenuOpen(false)} />
            </div>

            <div className="p-3 border-t border-line space-y-1.5">
              <PlatformAdminButton variant="sidebar" onBeforeNavigate={() => setIsMobileMenuOpen(false)} />
              <button
                onClick={handleLogout}
                className="flex items-center gap-3 px-3 py-2.5 w-full rounded-lg text-red-600 hover:bg-danger-light hover:text-red-700 transition-colors font-medium text-[15px]"
              >
                <LogOut size={18} />
                تسجيل الخروج
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 w-full overflow-x-clip pb-20 md:pb-0 min-h-screen flex flex-col transition-[margin] duration-200 ease-in-out ${
          isSidebarCollapsed ? 'md:mr-0' : 'md:mr-64'
        }`}
      >
        {/* Header */}
        <header className="bg-surface/90 backdrop-blur-md border-b border-line sticky top-0 z-40 px-4 md:px-8 h-16 flex items-center justify-between gap-2">
          {/* Desktop reopen sidebar button when collapsed */}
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
              <Link href="/dashboard/Overview" aria-label="Enterplan — لوحة القيادة" className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25">
                <EnterplanLogo size={24} />
              </Link>
            </div>
          )}

          <div className="md:hidden flex items-center gap-2">
            <Link href="/dashboard/Overview" className="flex items-center shrink-0" aria-label="Enterplan — لوحة القيادة">
              <EnterplanLogo variant="mark" size={26} />
            </Link>
            {workspace && (
              <>
                <span className="text-line-strong" aria-hidden="true">|</span>
                <Link
                  href="/dashboard/Overview"
                  title={`الانتقال إلى لوحة تحكم ${workspace.name}`}
                  className="text-xs font-semibold text-brand-blue hover:text-brand-blue-hover hover:underline transition-colors truncate max-w-[9rem] leading-tight"
                >
                  {workspace.name}
                </Link>
              </>
            )}
          </div>

          <div className="flex-1" /> {/* Spacer */}

          <div className="flex items-center gap-2 sm:gap-3 justify-end w-full md:w-auto">
            <PlatformAdminButton variant="header" />
            <button
              type="button"
              onClick={() => setIsFeedbackOpen(true)}
              title="رأيك يهمنا"
              aria-label="رأيك يهمنا"
              className="feedback-cta-btn group relative overflow-hidden inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-gradient-to-l from-indigo-50 via-brand-blue-light to-sky-50 hover:from-brand-blue hover:to-indigo-600 text-brand-blue hover:text-white border border-brand-blue/30 hover:border-brand-blue text-xs font-bold shadow-xs hover:shadow-md transition-all duration-200 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
            >
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-brand-blue group-hover:bg-white opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-blue group-hover:bg-white" />
              </span>
              <MessageSquareHeart
                size={16}
                className="shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
              />
              <span className="hidden sm:inline text-ink group-hover:text-white transition-colors">رأيك يهمنا</span>
            </button>
            <UserProfileDropdown />
            <button
              className="md:hidden p-2 text-ink-secondary hover:bg-surface-subtle hover:text-ink rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label={isMobileMenuOpen ? "إغلاق القائمة" : "فتح القائمة"}
            >
              {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-4 md:p-8 animate-in fade-in duration-500 max-w-7xl mx-auto w-full">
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
