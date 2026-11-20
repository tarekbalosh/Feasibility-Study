import React, { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { useProjects } from '@/hooks/useProjects';
import { useToolRuns } from '@/hooks/useToolRuns';
import { useDepartments } from '@/hooks/useDepartments';
import { usePlanSheet } from '@/hooks/usePlans';
import { useOrgMembers } from '@/hooks/useOrg';
import * as planService from '@/services/plan.service';
import { AllPlansSheet } from '@/components/plans/AllPlansSheet';
import { ToolRunCard } from '@/components/dashboard/ToolRunCard';
import { ProjectCard, ProjectCardSkeleton } from '@/components/dashboard/ProjectCard';
import { useAuth } from '@/context/AuthContext';
import { getAvailableTools } from '@/config/tools.registry';
import { useEnabledTools } from '@/hooks/useEnabledTools';
import { FilterBar, FilterItemConfig, FilterValues, DateRangeValue } from '@/components/ui/filters';
import { toast } from 'react-hot-toast';
import {
  Briefcase,
  Building2,
  BarChart3,
  CheckCircle2,
  AlertCircle,
  Filter,
  RotateCcw,
  Plus,
  LayoutGrid,
  Table2,
  Download,
  Loader2,
  User,
} from 'lucide-react';

export default function Plans() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { data: projects, isLoading, isError } = useProjects();
  const { data: toolRuns, isLoading: isLoadingRuns, isError: isErrorRuns } = useToolRuns({ enabled: isAuthenticated });
  const { data: departments } = useDepartments();
  const { data: orgMembers } = useOrgMembers(isAuthenticated);

  const [viewMode, setViewMode] = useState<'cards' | 'all'>('cards');
  const [viewHydrated, setViewHydrated] = useState(false);
  const [sheetPage, setSheetPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const [search, setSearch] = useState(() => (typeof router.query.search === 'string' ? router.query.search : ''));
  const [statusFilter, setStatusFilter] = useState(() => (typeof router.query.status === 'string' ? router.query.status : ''));
  const [deptFilter, setDeptFilter] = useState(() => (typeof router.query.department === 'string' ? router.query.department : ''));
  const [toolSlugFilter, setToolSlugFilter] = useState(() => (typeof router.query.tool === 'string' ? router.query.tool : ''));
  const [assigneeFilter, setAssigneeFilter] = useState(() => (typeof router.query.assignee === 'string' ? router.query.assignee : ''));
  const [importanceFilter, setImportanceFilter] = useState(() => (typeof router.query.importance === 'string' ? router.query.importance : ''));
  const [dateRange, setDateRange] = useState<DateRangeValue>(() => ({
    from: typeof router.query.start === 'string' ? router.query.start : undefined,
    to: typeof router.query.end === 'string' ? router.query.end : undefined,
  }));

  // استعادة وضع العرض من الرابط (?view=all) أو localStorage داخل try/catch
  useEffect(() => {
    if (!router.isReady || viewHydrated) return;
    const urlView = typeof router.query.view === 'string' ? router.query.view : null;
    if (urlView === 'all' || urlView === 'cards') {
      setViewMode(urlView);
      try {
        window.localStorage.setItem('plans_view_mode', urlView);
      } catch {
        // تجاهل أخطاء localStorage
      }
    } else {
      try {
        const saved = window.localStorage.getItem('plans_view_mode');
        if (saved === 'all' || saved === 'cards') setViewMode(saved);
      } catch {
        // تجاهل أخطاء localStorage
      }
    }
    setViewHydrated(true);
  }, [router.isReady, router.query.view, viewHydrated]);

  const handleViewChange = (next: 'cards' | 'all') => {
    setViewMode(next);
    try {
      window.localStorage.setItem('plans_view_mode', next);
    } catch {
      // تجاهل أخطاء localStorage
    }
  };

  useEffect(() => {
    if (!router.isReady || !viewHydrated) return;
    const nextQuery: Record<string, any> = { ...router.query };

    if (viewMode === 'all') nextQuery.view = 'all';
    else delete nextQuery.view;

    if (search.trim()) nextQuery.search = search.trim();
    else delete nextQuery.search;

    if (statusFilter) nextQuery.status = statusFilter;
    else delete nextQuery.status;

    if (deptFilter) nextQuery.department = deptFilter;
    else delete nextQuery.department;

    if (toolSlugFilter) nextQuery.tool = toolSlugFilter;
    else delete nextQuery.tool;

    if (assigneeFilter) nextQuery.assignee = assigneeFilter;
    else delete nextQuery.assignee;

    if (importanceFilter) nextQuery.importance = importanceFilter;
    else delete nextQuery.importance;

    if (dateRange.from) nextQuery.start = dateRange.from;
    else delete nextQuery.start;

    if (dateRange.to) nextQuery.end = dateRange.to;
    else delete nextQuery.end;

    router.push({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
  }, [viewMode, viewHydrated, search, statusFilter, deptFilter, toolSlugFilter, assigneeFilter, importanceFilter, dateRange.from, dateRange.to]);

  const { filterEnabledTools } = useEnabledTools();
  const availableTools = useMemo(() => filterEnabledTools(getAvailableTools()), [filterEnabledTools]);

  const taskStatusValues = new Set(['completed', 'in_progress', 'not_started', 'overdue']);
  const sheetFilters: planService.SheetFilterParams = useMemo(
    () => ({
      q: search.trim() || undefined,
      departmentId: deptFilter || undefined,
      tool: toolSlugFilter || undefined,
      assignee: assigneeFilter || undefined,
      importance: importanceFilter || undefined,
      status: statusFilter && taskStatusValues.has(statusFilter) ? statusFilter : undefined,
      start: dateRange.from || undefined,
      end: dateRange.to || undefined,
      page: sheetPage,
      limit: 6,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, deptFilter, toolSlugFilter, assigneeFilter, importanceFilter, statusFilter, dateRange.from, dateRange.to, sheetPage]
  );

  const {
    data: workspaceSheet,
    isLoading: isLoadingSheet,
    isFetching: isFetchingSheet,
    isError: isErrorSheet,
  } = usePlanSheet(null, sheetFilters, isAuthenticated && viewMode === 'all');

  const memberOptions = useMemo(() => {
    const map = new Map<string, string>();
    (Array.isArray(orgMembers) ? orgMembers : []).forEach((m: any) => {
      const name = m.name || m.user?.name || m.email;
      if (m.id && name) map.set(m.id, name);
    });
    (workspaceSheet?.rows ?? []).forEach((r: any) => {
      if (r.assignee?.id && r.assignee?.name) map.set(r.assignee.id, r.assignee.name);
      else if (r.assigneeName) map.set(r.assigneeName, r.assigneeName);
    });
    return Array.from(map.entries()).map(([value, label]) => ({
      value,
      label,
      initials: label.trim().slice(0, 2),
    }));
  }, [orgMembers, workspaceSheet?.rows]);

  const filterConfigs: FilterItemConfig[] = useMemo(() => {
    const list: FilterItemConfig[] = [
      {
        key: 'status',
        label: 'الحالة',
        type: 'select',
        icon: CheckCircle2,
        isAllOptionLabel: 'كل الحالات',
        options: [
          { value: 'completed', label: 'أنجزت', dotColor: '#10B981' },
          { value: 'in_progress', label: 'قيد الإنجاز', dotColor: '#3B82F6' },
          { value: 'not_started', label: 'لم تبدأ', dotColor: '#94A3B8' },
          { value: 'overdue', label: 'متأخرة', dotColor: '#EF4444' },
        ],
      },
    ];

    if (departments && departments.length > 0) {
      list.push({
        key: 'departmentId',
        label: 'القسم',
        type: 'select',
        icon: Building2,
        isAllOptionLabel: 'كل الأقسام',
        options: departments.map((d: any) => ({ value: d.id, label: d.name })),
        searchThreshold: 5,
      });
    }

    list.push({
      key: 'toolSlug',
      label: 'نوع الأداة',
      type: 'select',
      icon: BarChart3,
      isAllOptionLabel: 'جميع الأدوات',
      options: availableTools.map((t) => ({
        value: t.slug,
        label: t.name,
      })),
      searchThreshold: 5,
    });

    if (viewMode === 'all') {
      list.push({
        key: 'assignee',
        label: 'المسؤول',
        type: 'select',
        icon: User,
        isAllOptionLabel: 'كل المسؤولين',
        options: memberOptions,
        searchThreshold: 5,
      });

      list.push({
        key: 'importance',
        label: 'الأهمية',
        type: 'select',
        icon: AlertCircle,
        isAllOptionLabel: 'كل الأهميات',
        options: [
          { value: 'high', label: 'عالية', dotColor: '#EF4444' },
          { value: 'medium', label: 'متوسطة', dotColor: '#F59E0B' },
          { value: 'normal', label: 'عادية', dotColor: '#10B981' },
        ],
      });
    }

    list.push({
      key: 'dateRange',
      label: 'نطاق التاريخ',
      type: 'date-range',
    });

    return list;
  }, [departments, availableTools, viewMode, memberOptions]);

  const currentFilterValues: FilterValues = useMemo(
    () => ({
      status: statusFilter,
      departmentId: deptFilter,
      toolSlug: toolSlugFilter,
      dateRange,
      ...(viewMode === 'all' ? { assignee: assigneeFilter, importance: importanceFilter } : {}),
    }),
    [statusFilter, deptFilter, toolSlugFilter, dateRange, assigneeFilter, importanceFilter, viewMode]
  );

  const handleFilterChange = (key: string, val: any) => {
    setSheetPage(1);
    if (key === 'status') setStatusFilter(val || '');
    else if (key === 'departmentId') setDeptFilter(val || '');
    else if (key === 'toolSlug') setToolSlugFilter(val || '');
    else if (key === 'assignee') setAssigneeFilter(val || '');
    else if (key === 'importance') setImportanceFilter(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleClearAll = () => {
    setSheetPage(1);
    setSearch('');
    setStatusFilter('');
    setDeptFilter('');
    setToolSlugFilter('');
    setAssigneeFilter('');
    setImportanceFilter('');
    setDateRange({});
  };

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...exportParams } = sheetFilters;
      const blob = await planService.exportPlanSheet(null, exportParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'all-plans-sheet.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('تعذّر تصدير الملف');
    } finally {
      setExporting(false);
    }
  };

  const matchesDateRange = (rawDate?: string | null) => {
    if (!dateRange.from && !dateRange.to) return true;
    if (!rawDate) return false;
    const ts = new Date(rawDate).getTime();
    if (Number.isNaN(ts)) return false;
    if (dateRange.from) {
      const startTs = new Date(`${dateRange.from}T00:00:00.000`).getTime();
      if (!Number.isNaN(startTs) && ts < startTs) return false;
    }
    if (dateRange.to) {
      const endTs = new Date(`${dateRange.to}T23:59:59.999`).getTime();
      if (!Number.isNaN(endTs) && ts > endTs) return false;
    }
    return true;
  };

  const planStatusesById = useMemo(() => {
    const map = new Map<string, Set<string>>();
    (workspaceSheet?.rows || []).forEach((r: any) => {
      const keys = [r.planId, r.sourceRunId, r.projectId].filter(Boolean);
      const st = r.status || 'not_started';
      keys.forEach((k: string) => {
        if (!map.has(k)) map.set(k, new Set());
        map.get(k)!.add(st);
      });
    });
    return map;
  }, [workspaceSheet?.rows]);

  const filteredToolRuns = useMemo(() => {
    if (!toolRuns) return [];

    return toolRuns.filter((run) => {
      if (statusFilter && workspaceSheet?.rows) {
        const targetId = run.plan?.id || run.id;
        const statuses = planStatusesById.get(targetId) || planStatusesById.get(run.id);
        if (!statuses || !statuses.has(statusFilter)) {
          return false;
        }
      }
      if (toolSlugFilter && run.toolSlug !== toolSlugFilter) {
        return false;
      }
      if (deptFilter && run.department?.id !== deptFilter && (run as any).departmentId !== deptFilter && (run.plan as any)?.departmentId !== deptFilter) {
        return false;
      }
      if (!matchesDateRange((run as any).updatedAt || (run as any).createdAt)) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchesTitle = run.title?.toLowerCase().includes(q);
        const matchesSummary = run.summary?.toLowerCase().includes(q);
        const matchesPlan = run.plan?.name?.toLowerCase().includes(q);
        if (!matchesTitle && !matchesSummary && !matchesPlan) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolRuns, statusFilter, planStatusesById, workspaceSheet?.rows, toolSlugFilter, deptFilter, search, dateRange.from, dateRange.to]);

  const filteredProjects = useMemo(() => {
    if (!projects) return [];
    if (toolSlugFilter && toolSlugFilter !== 'feasibility-study') {
      return [];
    }

    return projects.filter((p) => {
      if (statusFilter && workspaceSheet?.rows) {
        const statuses = planStatusesById.get(p.id);
        if (!statuses || !statuses.has(statusFilter)) {
          return false;
        }
      }
      if (!matchesDateRange((p as any).updatedAt || (p as any).createdAt)) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const matchesName = p.name?.toLowerCase().includes(q);
        const matchesDesc = p.description?.toLowerCase().includes(q);
        const matchesInd = p.industry?.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesInd) return false;
      }
      return true;
    });
  }, [projects, toolSlugFilter, statusFilter, planStatusesById, workspaceSheet?.rows, search]);

  const totalCount = (projects?.length ?? 0) + (toolRuns?.length ?? 0);
  const totalFilteredCount = filteredProjects.length + filteredToolRuns.length;

  return (
    <DashboardLayout>
      <Head>
        <title>الخطط التشغيلية - Feasibility Suite</title>
      </Head>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Briefcase className="text-emerald-600" /> الخطط التشغيلية
          </h1>
          <p className="text-gray-500 text-sm mt-1">أدر الخطط التشغيلية التابعة للأقسام وتابع نسبة إنجازها.</p>
        </div>
      </div>

      {/* شريط البحث والفلاتر */}
      {!isLoading && !isLoadingRuns && totalCount > 0 && (
        <FilterBar
          filters={filterConfigs}
          values={currentFilterValues}
          onChange={handleFilterChange}
          onClearAll={handleClearAll}
          searchValue={search}
          onSearchChange={(q) => {
            setSheetPage(1);
            setSearch(q);
          }}
          searchPlaceholder="ابحث في الخطط والمشاريع..."
          totalResults={viewMode === 'all' ? (workspaceSheet?.summary?.totalPlans ?? totalFilteredCount) : totalFilteredCount}
          resultsLabel="خطة"
          isLoading={isLoading || isLoadingRuns || (viewMode === 'all' && isFetchingSheet)}
          extraActions={
            <div className="flex items-center gap-2">
              {/* مفتاح تبديل العرض: البطاقات / جميع الخطط */}
              <div
                role="group"
                aria-label="تبديل طريقة العرض"
                className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-xl p-1 h-[44px]"
              >
                <button
                  type="button"
                  onClick={() => handleViewChange('cards')}
                  aria-pressed={viewMode === 'cards'}
                  className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs font-semibold transition-all ${viewMode === 'cards'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <LayoutGrid size={14} />
                  <span>البطاقات</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleViewChange('all')}
                  aria-pressed={viewMode === 'all'}
                  className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-lg text-xs font-semibold transition-all ${viewMode === 'all'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Table2 size={14} />
                  <span>جميع الخطط</span>
                </button>
              </div>

              {viewMode === 'all' && (
                <button
                  type="button"
                  onClick={handleExportAll}
                  disabled={exporting || !workspaceSheet?.rows?.length}
                  className="inline-flex items-center gap-2 border border-emerald-600 text-emerald-700 px-3.5 h-[44px] rounded-xl text-xs font-semibold hover:bg-emerald-50 disabled:opacity-50 transition-all shrink-0"
                >
                  {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
                  <span>تصدير إلى Excel</span>
                </button>
              )}
            </div>
          }
        />
      )}

      {/* حالة الخطأ */}
      {(isError || isErrorRuns) && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex items-center gap-3 mb-8">
          <div className="bg-red-100 p-2 rounded-lg">
            <AlertCircle size={20} />
          </div>
          <p className="font-medium">حدث خطأ أثناء جلب الخطط. يرجى المحاولة مرة أخرى.</p>
        </div>
      )}

      {/* حالة التحميل */}
      {isLoading || isLoadingRuns ? (
        <div className="dashboard-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ProjectCardSkeleton key={i} index={i} />
          ))}
        </div>
      ) : totalCount === 0 ? (
        /* الحالة الفارغة */
        <div className="bg-white rounded-3xl border-2 border-dashed border-gray-200 p-12 text-center flex flex-col items-center justify-center">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center mb-4">
            <Briefcase size={32} />
          </div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">لا توجد خطط تشغيلية بعد</h3>
          <p className="text-gray-500 mb-6 text-sm max-w-md">
            كل مشروع أو تحليل تنتجه أدوات المنصة يظهر هنا كخطة تشغيلية.
          </p>
          <Link
            href="/tools"
            className="inline-flex items-center gap-2 bg-emerald-600 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-emerald-700 transition-colors shadow-sm"
          >
            <Plus size={18} />
            استعرض الأدوات
          </Link>
        </div>
      ) : viewMode === 'all' ? (
        /* عرض جميع الخطط في جدول شامل موحّد */
        <AllPlansSheet
          sheet={workspaceSheet}
          isLoading={isLoadingSheet}
          isError={isErrorSheet}
          searchQuery={search}
          hasActiveFilters={Boolean(
            search.trim() || statusFilter || deptFilter || toolSlugFilter || assigneeFilter || importanceFilter || dateRange.from || dateRange.to
          )}
          onClearFilters={handleClearAll}
          onLoadMore={() => setSheetPage((p) => p + 1)}
          isFetchingMore={isFetchingSheet && sheetPage > 1}
        />
      ) : totalFilteredCount === 0 ? (
        /* حالة عدم تطابق الفلاتر */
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
        /* شبكة البطاقات */
        <div className="dashboard-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pb-12">
          {filteredToolRuns.map((run, index) => (
            <ToolRunCard
              key={run.id}
              run={run}
              variant="plan"
              index={index}
            />
          ))}

          {filteredProjects.map((project, index) => (
            <ProjectCard
              key={project.id}
              project={project}
              variant="plan"
              index={filteredToolRuns.length + index}
            />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
