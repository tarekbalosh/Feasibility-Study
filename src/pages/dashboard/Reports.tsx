import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import axios from '@/lib/axios';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { formatDate as formatLatnDate, formatNumber } from '@/utils/formatters';
import {
  FileText,
  Trash2,
  AlertCircle,
  Calendar,
  Eye,
  BarChart3,
  Clock,
  Sparkles,
  Filter,
  Building2,
  User,
  RotateCcw,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Printer,
} from 'lucide-react';
import { useToolRuns, useDeleteToolRun } from '@/hooks/useToolRuns';
import { useDepartments } from '@/hooks/useDepartments';
import { useOrgMembers } from '@/hooks/useOrg';
import { getToolBySlug } from '@/config/tools.registry';
import { useAuth } from '@/context/AuthContext';
import { FilterBar, useSourceFilterConfig } from '@/components/ui/filters';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { FilterItemConfig, FilterValues, DateRangeValue } from '@/components/ui/filters/types';

/** Types matching the Prisma Report model */
interface LegacyReport {
  id: string;
  projectId: string;
  projectName?: string;
  activityType?: string;
  status?: string;
  createdAt: string;
  pdfPath?: string | null;
}

interface UnifiedReportItem {
  type: 'toolRun' | 'legacy';
  id: string;
  projectId: string;
  projectName?: string;
  toolSlug?: string;
  goalSources?: string[];
  planId?: string;
  planName?: string;
  departmentId?: string;
  departmentName?: string;
  userId?: string;
  userName?: string;
  createdAt: string;
  activityType?: string;
  status?: string;
  pdfPath?: string | null;
}

/** خريطة ألوان ثابتة لضمان عدم حذف الأصناف أثناء بناء الإنتاج (Tailwind purge) */
const STATIC_TOOL_THEMES: Record<
  string,
  { strip: string; bg: string; text: string }
> = {
  swot: {
    strip: 'from-sky-500 to-cyan-600',
    bg: 'bg-sky-50',
    text: 'text-sky-600',
  },
  pest: {
    strip: 'from-emerald-500 to-teal-600',
    bg: 'bg-emerald-50',
    text: 'text-emerald-600',
  },
  porter: {
    strip: 'from-teal-500 to-indigo-600',
    bg: 'bg-teal-50',
    text: 'text-teal-600',
  },
  'feasibility-study': {
    strip: 'from-indigo-500 to-blue-600',
    bg: 'bg-indigo-50',
    text: 'text-indigo-600',
  },
};

const DEFAULT_THEME = {
  strip: 'from-blue-500 to-indigo-600',
  bg: 'bg-blue-50',
  text: 'text-blue-600',
};

const fetchUserReports = async ({ queryKey }: any): Promise<{ reports: LegacyReport[]; total: number }> => {
  const [_key, { page, limit }] = queryKey;
  const res = await axios.get(`/reports?skip=${(page - 1) * limit}&take=${limit}`);
  return {
    reports: res.data.data.map((item: any) => ({
      id: item.reportId,
      projectName: item.projectName,
      activityType: item.industry,
      createdAt: item.createdAt,
      projectId: item.reportId,
      status: item.status,
    })),
    total: res.data.count,
  };
};

// --- Format helpers ---
const formatDate = (date: string | Date) => {
  return formatLatnDate(date, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const getRelativeTime = (date: string | Date) => {
  const now = new Date();
  const d = new Date(date);
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return 'اليوم';
  if (diffDays === 1) return 'أمس';
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  if (diffDays < 30) return `منذ ${Math.floor(diffDays / 7)} أسابيع`;
  if (diffDays < 365) return `منذ ${Math.floor(diffDays / 30)} أشهر`;
  return `منذ ${Math.floor(diffDays / 365)} سنوات`;
};

// --- Unified Report Card Component ---
const UnifiedReportCard = ({
  item,
  onDelete,
  index,
}: {
  item: UnifiedReportItem;
  onDelete: (id: string, title?: string) => void;
  index: number;
}) => {
  const isToolRun = item.type === 'toolRun';

  let theme = DEFAULT_THEME;
  let Icon = BarChart3;
  let activityType = item.activityType || 'غير محدد';
  let openHref = '';

  if (isToolRun) {
    const tool = getToolBySlug(item.toolSlug);
    if (tool) {
      Icon = tool.icon;
      activityType = tool.name;
    }
    theme = (item.toolSlug && STATIC_TOOL_THEMES[item.toolSlug]) || DEFAULT_THEME;
    // فتح صفحة التقرير النهائي للقراءة والطباعة/PDF بدل فتح الأداة في وضع التحرير
    openHref = `/dashboard/reports/${item.id}`;
  } else {
    const isGood = typeof item.status === 'string' && item.status.includes('جيد');
    const isExcellent = typeof item.status === 'string' && item.status.includes('ممتاز');
    if (isExcellent) {
      theme = DEFAULT_THEME;
    } else if (isGood) {
      theme = {
        strip: 'from-emerald-500 to-teal-600',
        bg: 'bg-emerald-50',
        text: 'text-emerald-600',
      };
    } else {
      theme = {
        strip: 'from-rose-500 to-red-600',
        bg: 'bg-rose-50',
        text: 'text-rose-600',
      };
    }
    openHref = `/tools/feasibility-study/start?edit=${item.projectId}&returnTo=${encodeURIComponent('/dashboard/Reports')}`;
  }

  return (
    <div
      className="group relative bg-white rounded-2xl border border-slate-200/80 overflow-hidden transition-all duration-300 hover:shadow-lg hover:border-slate-300/80 hover:-translate-y-0.5 flex flex-col"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <div className={`h-1.5 bg-gradient-to-l ${theme.strip}`} />
      <div className="p-5 pb-4 flex-1">
        <div className="flex items-start justify-between mb-4 gap-2">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className={`shrink-0 w-10 h-10 rounded-xl ${theme.bg} flex items-center justify-center`}>
              <Icon size={19} className={theme.text} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-slate-900 truncate leading-snug" title={item.projectName}>
                {item.projectName || 'تقرير بدون عنوان'}
              </h3>
              <div className="flex items-center gap-1.5 mt-0.5">
                <Clock size={12} className="text-slate-400 shrink-0" />
                <span className="text-xs text-slate-400">{getRelativeTime(item.createdAt)}</span>
              </div>
            </div>
          </div>

          {/* مسار الحذف متوفر لتحليلات الأدوات (toolRuns)؛ يظهر دائمًا لدعم الجوال */}
          {isToolRun && (
            <button
              type="button"
              onClick={() => onDelete(item.id, item.projectName)}
              aria-label={`حذف تقرير ${item.projectName || ''}`}
              title="حذف التقرير"
              className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 mb-4">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${theme.bg} ${theme.text}`}>
            <Icon size={12} />
            {activityType}
          </span>
          {isToolRun && item.planName && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
              خطة: {item.planName}
            </span>
          )}
          {item.departmentName && item.departmentName.trim() !== '—' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-50 text-slate-600 border border-slate-200">
              {item.departmentName}
            </span>
          )}
          {item.userName && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-indigo-50 text-indigo-600 border border-indigo-100">
              {item.userName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Calendar size={13} />
          <span>{formatDate(item.createdAt)}</span>
        </div>
      </div>

      <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3 flex items-center justify-between gap-2">
        <Link
          href={openHref}
          className={`inline-flex items-center gap-1.5 text-sm font-semibold ${theme.text} hover:opacity-80 transition-opacity`}
        >
          <Eye size={16} />
          <span>{isToolRun ? 'عرض التقرير النهائي' : 'فتح الدراسة'}</span>
        </Link>

        {isToolRun && (
          <Link
            href={openHref}
            title="فتح للطباعة أو حفظ PDF"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:border-slate-300 hover:text-slate-900 transition-colors"
          >
            <Printer size={13} />
            <span>طباعة / PDF</span>
          </Link>
        )}
      </div>
    </div>
  );
};

const SkeletonCard = ({ index }: { index: number }) => (
  <div
    className="bg-white rounded-2xl border border-slate-100 overflow-hidden animate-pulse"
    style={{ animationDelay: `${index * 80}ms` }}
  >
    <div className="h-1.5 bg-slate-200" />
    <div className="p-5 pb-4">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-slate-100" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-slate-100 rounded-lg w-3/4" />
          <div className="h-3 bg-slate-50 rounded-lg w-1/3" />
        </div>
      </div>
      <div className="flex gap-2 mb-4">
        <div className="h-6 bg-slate-100 rounded-lg w-20" />
      </div>
      <div className="h-3 bg-slate-50 rounded-lg w-2/5" />
    </div>
    <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3">
      <div className="h-5 bg-slate-100 rounded-lg w-28" />
    </div>
  </div>
);

export default function Reports() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();

  const [page, setPage] = useState(1);
  const limit = 9;

  const { data: legacyData, isLoading: isLoadingLegacy, isError: isErrorLegacy } = useQuery({
    queryKey: ['userReports', { page, limit }],
    queryFn: fetchUserReports,
    placeholderData: keepPreviousData,
  });

  const { data: toolRuns, isLoading: isLoadingRuns, isError: isErrorRuns } = useToolRuns({
    enabled: isAuthenticated,
  });
  const { mutate: deleteToolRun, isPending: isDeleting } = useDeleteToolRun();
  const { data: departments } = useDepartments();
  const { data: membersList } = useOrgMembers();

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title?: string } | null>(null);

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteToolRun(deleteTarget.id, {
      onSettled: () => setDeleteTarget(null),
    });
  };

  // URL Query / Filter States
  const [search, setSearch] = useState<string>('');
  const [sourceFilter, setSourceFilter] = useState<string>('');
  const [deptFilter, setDeptFilter] = useState<string>('');
  const [planFilter, setPlanFilter] = useState<string>('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('');
  const [dateRange, setDateRange] = useState<DateRangeValue>({});

  const syncToUrl = useCallback(
    (updates: Record<string, any>) => {
      const nextQuery = { ...router.query, ...updates };
      delete nextQuery.toolSlug;
      delete nextQuery.tool;
      delete nextQuery.type;
      Object.keys(nextQuery).forEach((k) => {
        if (nextQuery[k] === '' || nextQuery[k] === undefined || nextQuery[k] === null) {
          delete nextQuery[k];
        }
      });
      void router.replace({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
    },
    [router]
  );

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.q !== undefined) setSearch(String(router.query.q));
    const urlSrc = router.query.source ?? router.query.toolSlug ?? router.query.tool ?? router.query.type;
    if (urlSrc !== undefined) setSourceFilter(String(urlSrc));
    if (router.query.departmentId !== undefined) setDeptFilter(String(router.query.departmentId));
    if (router.query.planId !== undefined) setPlanFilter(String(router.query.planId));
    if (router.query.assignee !== undefined) setAssigneeFilter(String(router.query.assignee));
    if (router.query.startDate !== undefined || router.query.endDate !== undefined) {
      setDateRange({
        from: router.query.startDate ? String(router.query.startDate) : undefined,
        to: router.query.endDate ? String(router.query.endDate) : undefined,
      });
    }
  }, [router.isReady, router.query]);

  // Combine data
  const combinedReports = useMemo(() => {
    const list: UnifiedReportItem[] = [];

    if (toolRuns) {
      const formattedRuns: UnifiedReportItem[] = toolRuns.map((run) => ({
        type: 'toolRun',
        id: run.id,
        projectId: run.id,
        projectName: run.title,
        toolSlug: run.toolSlug,
        goalSources: Array.isArray((run as any).goalSources)
          ? (run as any).goalSources
          : [run.toolSlug],
        planId: run.plan?.id,
        planName: run.plan?.name,
        departmentId: run.department?.id || (run as any).departmentId,
        departmentName: run.department?.name,
        userId: run.user?.id,
        userName: run.user?.name,
        createdAt: run.createdAt || run.updatedAt,
      }));
      list.push(...formattedRuns);
    }

    if (legacyData?.reports) {
      const formattedLegacy: UnifiedReportItem[] = legacyData.reports.map((rep) => ({
        type: 'legacy',
        id: rep.id,
        projectId: rep.projectId,
        projectName: rep.projectName,
        activityType: rep.activityType,
        createdAt: rep.createdAt,
        status: rep.status,
        pdfPath: rep.pdfPath,
        toolSlug: 'feasibility-study',
      }));
      list.push(...formattedLegacy);
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  }, [toolRuns, legacyData]);

  // خيارات الخطط المرتبطة
  const planOptions = useMemo(() => {
    const map = new Map<string, string>();
    combinedReports.forEach((r) => {
      if (r.planId && r.planName) map.set(r.planId, r.planName);
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [combinedReports]);

  // خيارات المسؤولين مطابقة لمعرّف المستخدم (userId) المستخدم في report.userId
  const assigneeOptions = useMemo(() => {
    const map = new Map<string, string>();
    (Array.isArray(membersList) ? membersList : []).forEach((m: any) => {
      const uid = m.user?.id || m.userId;
      const name = m.user?.name || m.name || m.email;
      if (uid && name) map.set(uid, name);
    });
    combinedReports.forEach((r) => {
      if (r.userId && r.userName && !map.has(r.userId)) {
        map.set(r.userId, r.userName);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({
      value,
      label,
      initials: label.trim().slice(0, 2),
    }));
  }, [membersList, combinedReports]);

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

  const filterConfigs: FilterItemConfig[] = useMemo(() => {
    const list: FilterItemConfig[] = [sourceFilterConfig];

    if (planOptions.length > 0) {
      list.push({
        key: 'planId',
        label: 'الخطة',
        type: 'select',
        icon: Briefcase,
        isAllOptionLabel: 'كل الخطط',
        options: planOptions,
        searchThreshold: 5,
      });
    }

    if (Array.isArray(departments) && departments.length > 0) {
      list.push({
        key: 'departmentId',
        label: 'القسم',
        type: 'select',
        icon: Building2,
        isAllOptionLabel: 'كل الأقسام',
        options: departments.map((d: any) => ({
          value: d.id,
          label: d.name,
          dotColor: d.color || '#1A4BE6',
        })),
        searchThreshold: 5,
      });
    }

    if (assigneeOptions.length > 0) {
      list.push({
        key: 'assignee',
        label: 'المسؤول',
        type: 'select',
        icon: User,
        isAllOptionLabel: 'كل المسؤولين',
        options: assigneeOptions,
        searchThreshold: 5,
      });
    }

    list.push({
      key: 'dateRange',
      label: 'نطاق التاريخ',
      type: 'date-range',
      icon: Calendar,
    });

    return list;
  }, [departments, planOptions, assigneeOptions, sourceFilterConfig]);

  const currentFilterValues: FilterValues = useMemo(
    () => ({
      source: sourceFilter,
      planId: planFilter,
      departmentId: deptFilter,
      assignee: assigneeFilter,
      dateRange,
    }),
    [sourceFilter, planFilter, deptFilter, assigneeFilter, dateRange]
  );

  const handleFilterChange = (key: string, val: any) => {
    if (key === 'source' || key === 'toolSlug') {
      const v = val || '';
      setSourceFilter(v);
      syncToUrl({ source: v });
    } else if (key === 'planId') {
      const v = val || '';
      setPlanFilter(v);
      syncToUrl({ planId: v });
    } else if (key === 'departmentId') {
      const v = val || '';
      setDeptFilter(v);
      syncToUrl({ departmentId: v });
    } else if (key === 'assignee') {
      const v = val || '';
      setAssigneeFilter(v);
      syncToUrl({ assignee: v });
    } else if (key === 'dateRange') {
      const range = (val as DateRangeValue) || {};
      setDateRange(range);
      syncToUrl({ startDate: range.from || '', endDate: range.to || '' });
    }
  };

  const handleSearchChange = (q: string) => {
    setSearch(q);
    syncToUrl({ q });
  };

  const handleClearAll = () => {
    setSearch('');
    setSourceFilter('');
    setPlanFilter('');
    setDeptFilter('');
    setAssigneeFilter('');
    setDateRange({});
    syncToUrl({
      q: '',
      source: '',
      planId: '',
      departmentId: '',
      assignee: '',
      startDate: '',
      endDate: '',
    });
  };

  const filteredReports = useMemo(() => {
    return combinedReports.filter((report) => {
      if (sourceFilter) {
        const sources: string[] = Array.isArray(report.goalSources)
          ? report.goalSources
          : report.toolSlug
            ? [report.toolSlug]
            : [];
        if (report.toolSlug !== sourceFilter && !sources.includes(sourceFilter)) {
          return false;
        }
      }
      if (planFilter && report.planId !== planFilter) {
        return false;
      }
      if (deptFilter && report.departmentId !== deptFilter) {
        return false;
      }
      if (assigneeFilter && report.userId !== assigneeFilter) {
        return false;
      }
      if (dateRange.from || dateRange.to) {
        const itemDate = new Date(report.createdAt);
        if (dateRange.from && itemDate < new Date(`${dateRange.from}T00:00:00`)) return false;
        if (dateRange.to && itemDate > new Date(`${dateRange.to}T23:59:59.999`)) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchesName = report.projectName?.toLowerCase().includes(q);
        const matchesActivity = report.activityType?.toLowerCase().includes(q);
        const matchesPlan = report.planName?.toLowerCase().includes(q);
        const matchesDept = report.departmentName?.toLowerCase().includes(q);
        const matchesUser = report.userName?.toLowerCase().includes(q);
        if (!matchesName && !matchesActivity && !matchesPlan && !matchesDept && !matchesUser) {
          return false;
        }
      }
      return true;
    });
  }, [combinedReports, sourceFilter, planFilter, deptFilter, assigneeFilter, dateRange, search]);

  const isLoading = isLoadingLegacy || isLoadingRuns;
  const isError = isErrorLegacy || isErrorRuns;
  const totalLegacyPages = Math.max(1, Math.ceil((legacyData?.total ?? 0) / limit));

  return (
    <DashboardLayout>
      <Head>
        <title>التقارير النهائية - Enterplan</title>
      </Head>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <FileText className="text-brand-blue" size={24} />
            تقارير المشاريع والأدوات
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            استعرض التقارير النهائية الجاهزة للقراءة والطباعة وحفظها بصيغة PDF.
          </p>
        </div>
      </div>

      {isError && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex items-center gap-3 mb-6">
          <div className="bg-red-100 p-2 rounded-lg">
            <AlertCircle size={20} />
          </div>
          <p className="font-medium text-sm">حدث خطأ أثناء جلب التقارير. يرجى المحاولة مرة أخرى.</p>
        </div>
      )}

      {/* ── Filters Bar ────────────────────────────────── */}
      {!isLoading && combinedReports.length > 0 && (
        <div className="mb-6">
          <FilterBar
            filters={filterConfigs}
            values={currentFilterValues}
            onChange={handleFilterChange}
            onClearAll={handleClearAll}
            searchValue={search}
            onSearchChange={handleSearchChange}
            searchPlaceholder="ابحث في التقارير والمخرجات..."
            totalResults={filteredReports.length}
            resultsLabel="تقرير ومخرج"
            isLoading={isLoading}
          />
        </div>
      )}

      {isLoading ? (
        <div className="dashboard-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <SkeletonCard key={i} index={i} />
          ))}
        </div>
      ) : combinedReports.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-dashed border-gray-200 p-12 text-center flex flex-col items-center justify-center">
          <div className="w-16 h-16 bg-brand-blue-light text-brand-blue border border-brand-blue-border rounded-2xl flex items-center justify-center mb-4">
            <FileText size={30} />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">لا توجد تقارير حالياً</h3>
          <p className="text-gray-500 text-sm mb-6 max-w-md leading-relaxed">
            قم بإنشاء واستخدام الأدوات المختلفة أو دراسات الجدوى لتظهر تقاريرك النهائية هنا.
          </p>
          <Link
            href="/tools"
            className="inline-flex items-center gap-2 bg-brand-blue hover:bg-brand-blue-hover text-white px-6 py-2.5 rounded-xl text-sm font-semibold transition-colors shadow-sm"
          >
            <Sparkles size={17} />
            استكشاف الأدوات
          </Link>
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="bg-white rounded-3xl border border-gray-100 p-12 text-center flex flex-col items-center justify-center">
          <div className="w-16 h-16 bg-gray-50 text-gray-400 rounded-2xl flex items-center justify-center mb-4">
            <Filter size={28} />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">لا توجد نتائج مطابقة</h3>
          <p className="text-gray-500 text-sm">جرب إزالة بعض الفلاتر لرؤية المزيد من النتائج</p>
          <button
            type="button"
            onClick={handleClearAll}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 transition-colors"
          >
            <RotateCcw size={13} />
            <span>مسح الفلاتر</span>
          </button>
        </div>
      ) : (
        <>
          <div className="dashboard-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pb-8">
            {filteredReports.map((report, index) => (
              <UnifiedReportCard
                key={`${report.type}-${report.id}`}
                item={report}
                onDelete={(id, title) => setDeleteTarget({ id, title })}
                index={index}
              />
            ))}
          </div>

          {totalLegacyPages > 1 && (
            <div className="flex items-center justify-center gap-3 pb-10">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 transition-colors"
              >
                <ChevronRight size={14} />
                السابق
              </button>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                صفحة {formatNumber(page)} من {formatNumber(totalLegacyPages)}
              </span>
              <button
                type="button"
                disabled={page >= totalLegacyPages}
                onClick={() => setPage((p) => Math.min(totalLegacyPages, p + 1))}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 transition-colors"
              >
                التالي
                <ChevronLeft size={14} />
              </button>
            </div>
          )}
        </>
      )}

      {/* نافذة تأكيد الحذف الموحّدة */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="حذف التقرير"
        message={
          <>
            هل أنت متأكد من حذف «{deleteTarget?.title || 'هذا التقرير'}»؟ سيتم
            حذفه نهائياً ولا يمكن التراجع عن هذا الإجراء.
          </>
        }
        confirmLabel={isDeleting ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
        cancelLabel="إلغاء"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
