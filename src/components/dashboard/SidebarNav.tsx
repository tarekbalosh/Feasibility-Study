import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  LayoutDashboard,
  Building2,
  Briefcase,
  Target,
  ListChecks,
  Users,
  MessageSquare,
  FileText,
  Compass,
  ChevronDown,
  MoreHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useChat } from '@/context/ChatContext';
import {
  getNavPlanningTools,
  getToolNavPath,
} from '@/config/tools.registry';
import { useEnabledTools } from '@/hooks/useEnabledTools';
import type { ToolDefinition } from '@/types/tool';

const STORAGE_KEY = 'sidebar_planning_expanded';
const MORE_STORAGE_KEY = 'sidebar_more_expanded';

interface SidebarNavProps {
  onItemClick?: () => void;
  className?: string;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({ onItemClick, className = '' }) => {
  const router = useRouter();
  const { workspace } = useWorkspace();
  const { totalUnreadCount } = useChat();
  const { isToolDisabled } = useEnabledTools();

  const isAdminOrOwner = workspace?.role === 'owner' || workspace?.role === 'admin';

  // جلب جميع الأدوات المخصصة لدور المستخدم، مع عرض المفعّلة (تجريبي) أولاً ثم قريبًا
  const tools = useMemo(() => {
    const raw = getNavPlanningTools(workspace?.role, true);
    const active = raw.filter((t) => !isToolDisabled(t.slug) && t.status !== 'soon');
    const comingSoon = raw.filter((t) => isToolDisabled(t.slug) || t.status === 'soon');
    return [...active, ...comingSoon];
  }, [workspace?.role, isToolDisabled]);

  // فحص ما إذا كانت الصفحة الحالية تطابق إحدى الأدوات
  const isToolActive = (tool: ToolDefinition): boolean => {
    const currentPath = router.pathname;
    const currentAsPath = router.asPath;
    const navPath = getToolNavPath(tool);

    if (currentPath === navPath || currentAsPath === navPath) return true;
    if (tool.legacyPath && (currentPath.includes(tool.legacyPath) || currentAsPath.includes(tool.legacyPath))) {
      return true;
    }
    if (currentAsPath.startsWith(`/tools/${tool.slug}`)) return true;
    if (currentPath.startsWith(`/tools/${tool.slug}`)) return true;
    if (router.query.slug === tool.slug) return true;
    return false;
  };

  // هل عنصر "التخطيط" أو إحدى أدواته نشطة الآن؟
  const isPlanningActive = useMemo(() => {
    if (!tools || tools.length === 0) return false;
    return tools.some(isToolActive) || router.pathname.startsWith('/tools');
  }, [tools, router.pathname, router.asPath, router.query.slug]);

  // حالة الفتح / الإغلاق للقائمة المنسدلة (التخطيط) ومجموعة (المزيد)
  const [isPlanningOpen, setIsPlanningOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  // مراجع عناصر القائمة للتحكم بالكيبورد
  const planningButtonRef = useRef<HTMLButtonElement | null>(null);
  const toolRefs = useRef<(HTMLAnchorElement | null)[]>([]);

  // العناصر داخل مجموعة "المزيد"
  const moreItems = useMemo(
    () => [
      { name: 'الفريق', href: '/dashboard/Team', icon: Users },
      ...(isAdminOrOwner ? [{ name: 'الأقسام', href: '/dashboard/Departments', icon: Building2 }] : []),
    ],
    [isAdminOrOwner]
  );

  const isMoreActive = useMemo(
    () => moreItems.some((item) => router.pathname.toLowerCase().includes(item.href.toLowerCase())),
    [moreItems, router.pathname]
  );

  // استرجاع الحالة من localStorage أو الفتح التلقائي عند دخول صفحة أداة
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isPlanningActive) {
      setIsPlanningOpen(true);
      return;
    }

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        setIsPlanningOpen(saved === 'true');
      }
    } catch {
      // تجاهل أخطاء التخزين
    }
  }, [isPlanningActive]);

  // استرجاع حالة مجموعة "المزيد" أو فتحها تلقائياً عند وجود صفحة نشطة داخلها
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isMoreActive) {
      setIsMoreOpen(true);
      return;
    }

    try {
      const saved = localStorage.getItem(MORE_STORAGE_KEY);
      if (saved !== null) {
        setIsMoreOpen(saved === 'true');
      }
    } catch {
      // تجاهل أخطاء التخزين
    }
  }, [isMoreActive]);

  // تبديل حالة الفتح والإغلاق مع الحفظ في localStorage
  const togglePlanning = () => {
    setIsPlanningOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // تجاهل أخطاء التخزين
      }
      return next;
    });
  };

  const toggleMore = () => {
    setIsMoreOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MORE_STORAGE_KEY, String(next));
      } catch {
        // تجاهل أخطاء التخزين
      }
      return next;
    });
  };

  // معالجة مفاتيح الكيبورد على زر "التخطيط" الرئيسي
  const handleParentKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      togglePlanning();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isPlanningOpen) {
        setIsPlanningOpen(true);
      }
      setTimeout(() => {
        const firstFocusable = toolRefs.current.find((ref) => ref !== null);
        firstFocusable?.focus();
      }, 50);
    } else if (e.key === 'Escape' && isPlanningOpen) {
      e.preventDefault();
      setIsPlanningOpen(false);
    }
  };

  // معالجة مفاتيح الكيبورد داخل عناصر الأدوات الفرعية
  const handleToolKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>, index: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      for (let i = index + 1; i < toolRefs.current.length; i++) {
        if (toolRefs.current[i]) {
          toolRefs.current[i]?.focus();
          return;
        }
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      for (let i = index - 1; i >= 0; i--) {
        if (toolRefs.current[i]) {
          toolRefs.current[i]?.focus();
          return;
        }
      }
      // إذا كنا في أول عنصر، نرجع الفوكس إلى الزر الأب
      planningButtonRef.current?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsPlanningOpen(false);
      planningButtonRef.current?.focus();
    }
  };

  // العناصر التي تلي "التخطيط" بالترتيب المعتمد:
  // لوحة القيادة → التخطيط → الخطط التشغيلية → إدارة الأهداف → إدارة المهام → الدردشة → التقارير → المزيد (الفريق، الأقسام)
  const overviewItem = { name: 'لوحة القيادة', href: '/dashboard/Overview', icon: LayoutDashboard };

  const navItemsAfter = [
    { name: 'الخطط التشغيلية', href: '/dashboard/Plans', icon: Briefcase },
    { name: 'إدارة الأهداف', href: '/dashboard/Goals', icon: Target },
    { name: 'إدارة المهام', href: '/dashboard/Tasks', icon: ListChecks },
    { name: 'الدردشة', href: '/dashboard/Chat', icon: MessageSquare, badge: totalUnreadCount },
    { name: 'التقارير', href: '/dashboard/Reports', icon: FileText },
  ];

  const renderStandardItem = (item: {
    name: string;
    href: string;
    icon: LucideIcon;
    badge?: number;
  }) => {
    const isActive = router.pathname.toLowerCase().includes(item.href.toLowerCase());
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
        <div className="flex items-center gap-3">
          <Icon size={18} strokeWidth={isActive ? 2.25 : 1.75} className={isActive ? 'text-brand-blue' : 'text-ink-secondary'} />
          <span>{item.name}</span>
        </div>
        {item.badge && item.badge > 0 ? (
          <span className="min-w-[20px] px-1.5 py-0.5 text-center text-[11px] font-semibold bg-brand-blue text-white rounded-full">
            {item.badge}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <nav className={`space-y-1 ${className}`} aria-label="شريط التنقل الرئيسي">
      {/* 1. لوحة القيادة */}
      {renderStandardItem(overviewItem)}

      {/* 2. عنصر قائمة "التخطيط" المنسدلة — يظهر فقط إذا وُجدت أدوات متاحة */}
      {tools.length > 0 && (
        <div className="relative">
          <button
            ref={planningButtonRef}
            type="button"
            id="planning-menu-button"
            aria-expanded={isPlanningOpen}
            aria-controls="planning-tools-subnav"
            aria-haspopup="true"
            onClick={togglePlanning}
            onKeyDown={handleParentKeyDown}
            className={`nav-item w-full justify-between select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
              isPlanningActive ? 'nav-item-active' : ''
            }`}
          >
            <div className="flex items-center gap-3">
              <Compass
                size={18}
                strokeWidth={isPlanningActive ? 2.25 : 1.75}
                className={isPlanningActive ? 'text-brand-blue' : 'text-ink-secondary'}
                aria-hidden="true"
              />
              <span>التخطيط</span>
            </div>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={`text-ink-muted transition-transform duration-200 ease-in-out motion-reduce:transition-none ${
                isPlanningOpen ? 'rotate-180 text-brand-blue' : ''
              }`}
            />
          </button>

          {/* القائمة الفرعية مع خط الشجرة (Tree Line) وحركة انسدال سلسة */}
          <div
            id="planning-tools-subnav"
            role="region"
            aria-labelledby="planning-menu-button"
            className={`overflow-hidden transition-all duration-300 ease-in-out motion-reduce:transition-none ${
              isPlanningOpen
                ? 'max-h-[500px] opacity-100 mt-1 mb-1'
                : 'max-h-0 opacity-0 pointer-events-none'
            }`}
          >
            <div className="ms-5 ps-3 border-s border-line space-y-0.5 py-1">
              {tools.map((tool, idx) => {
                const active = isToolActive(tool);
                const isDisabled = isToolDisabled(tool.slug);
                const isSoon = tool.status === 'soon';
                const ToolIcon = tool.icon;
                const navPath = getToolNavPath(tool);

                if (isDisabled) {
                  return (
                    <div
                      key={tool.slug}
                      className="flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-ink-muted cursor-not-allowed select-none opacity-70"
                      aria-disabled="true"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ToolIcon size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" aria-hidden="true" />
                        <span className="truncate">{tool.name}</span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md border border-line bg-surface-subtle text-ink-muted font-semibold shrink-0">
                        قريبًا
                      </span>
                    </div>
                  );
                }

                if (isSoon) {
                  return (
                    <div
                      key={tool.slug}
                      className="flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-ink-muted cursor-not-allowed select-none"
                      aria-disabled="true"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ToolIcon size={16} strokeWidth={1.75} className="text-ink-muted shrink-0" aria-hidden="true" />
                        <span className="truncate">{tool.name}</span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md border border-line bg-surface-subtle text-ink-muted font-semibold shrink-0">
                        قريبًا
                      </span>
                    </div>
                  );
                }

                return (
                  <Link
                    key={tool.slug}
                    href={navPath}
                    ref={(el) => {
                      toolRefs.current[idx] = el;
                    }}
                    onClick={onItemClick}
                    onKeyDown={(e) => handleToolKeyDown(e, idx)}
                    aria-current={active ? 'page' : undefined}
                    className={`group flex items-center justify-between px-3 py-2 min-h-[44px] lg:min-h-0 rounded-lg text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                      active
                        ? 'bg-brand-blue-light text-brand-blue font-semibold'
                        : 'text-ink/80 hover:bg-surface-subtle hover:text-ink font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ToolIcon
                        size={16}
                        aria-hidden="true"
                        strokeWidth={active ? 2.25 : 1.75}
                        className={`shrink-0 transition-colors ${
                          active ? 'text-brand-blue' : 'text-ink-muted group-hover:text-ink'
                        }`}
                      />
                      <span className="truncate">{tool.name}</span>
                    </div>
                    {tool.status === 'beta' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-warning-light text-amber-700 border border-amber-200 font-semibold shrink-0">
                        تجريبي
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3-7. الخطط التشغيلية، إدارة الأهداف، إدارة المهام، الدردشة، التقارير */}
      {navItemsAfter.map(renderStandardItem)}

      {/* 8. مجموعة "المزيد" المطوية (الفريق والأقسام) */}
      <div className="pt-2 mt-2 border-t border-line/70">
        <button
          type="button"
          id="more-menu-button"
          aria-expanded={isMoreOpen}
          aria-controls="more-subnav"
          onClick={toggleMore}
          className={`nav-item w-full justify-between select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
            isMoreActive && !isMoreOpen ? 'nav-item-active' : ''
          }`}
        >
          <div className="flex items-center gap-3">
            <MoreHorizontal
              size={18}
              strokeWidth={1.75}
              className={isMoreActive ? 'text-brand-blue' : 'text-ink-secondary'}
              aria-hidden="true"
            />
            <span>المزيد</span>
          </div>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={`text-ink-muted transition-transform duration-200 ease-in-out motion-reduce:transition-none ${
              isMoreOpen ? 'rotate-180 text-brand-blue' : ''
            }`}
          />
        </button>

        <div
          id="more-subnav"
          role="region"
          aria-labelledby="more-menu-button"
          className={`overflow-hidden transition-all duration-300 ease-in-out motion-reduce:transition-none ${
            isMoreOpen
              ? 'max-h-[240px] opacity-100 mt-1 mb-1'
              : 'max-h-0 opacity-0 pointer-events-none'
          }`}
        >
          <div className="mr-5 pr-3 border-r border-line space-y-0.5 py-1">
            {moreItems.map((item) => {
              const isActive = router.pathname.toLowerCase().includes(item.href.toLowerCase());
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={onItemClick}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex items-center gap-2.5 px-3 py-2 min-h-[44px] lg:min-h-0 rounded-lg text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                    isActive
                      ? 'bg-brand-blue-light text-brand-blue font-semibold'
                      : 'text-ink/80 hover:bg-surface-subtle hover:text-ink font-medium'
                  }`}
                >
                  <Icon
                    size={16}
                    aria-hidden="true"
                    strokeWidth={isActive ? 2.25 : 1.75}
                    className={`shrink-0 transition-colors ${
                      isActive ? 'text-brand-blue' : 'text-ink-muted group-hover:text-ink'
                    }`}
                  />
                  <span className="truncate">{item.name}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </nav>
  );
};
