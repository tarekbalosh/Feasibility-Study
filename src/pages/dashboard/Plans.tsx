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
import { FilterBar, FilterItemConfig, FilterValues, DateRangeValue, useSourceFilterConfig } from '@/components/ui/filters';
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
  const [planFilter, setPlanFilter] = useState(() => (typeof router.query.planId === 'string' ? router.query.planId : ''));
  const [sourceFilter, setSourceFilter] = useState(() => {
    if (typeof router.query.source === 'string') return router.query.source;
    if (typeof router.query.tool === 'string') return router.query.tool;
    if (typeof router.query.type === 'string') return router.query.type;
    return '';
  });
  const [assigneeFilter, setAssigneeFilter] = useState(() => (typeof router.query.assignee === 'string' ? router.query.assignee : ''));
  const [importanceFilter, setImportanceFilter] = useState(() => (typeof router.query.importance === 'string' ? router.query.importance : ''));
  const [dateRange, setDateRange] = useState<DateRangeValue>(() => ({
    from: typeof router.query.start === 'string' ? router.query.start : undefined,
    to: typeof router.query.end === 'string' ? router.query.end : undefined,
  }));

  // دعم قراءة المعاملات القديمة (tool/type) من الرابط وتحويلها تلقائياً إلى source
  useEffect(() => {
    if (!router.isReady) return;
    const urlSource =
      typeof router.query.source === 'string'
        ? router.query.source
        : typeof router.query.tool === 'string'
          ? router.query.tool
          : typeof router.query.type === 'string'
            ? router.query.type
            : undefined;
    if (urlSource !== undefined && urlSource !== sourceFilter) {
      setSourceFilter(urlSource);
    }
    const urlPlanId = typeof router.query.planId === 'string' ? router.query.planId : undefined;
    if (urlPlanId !== undefined && urlPlanId !== planFilter) {
      setPlanFilter(urlPlanId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.source, router.query.tool, router.query.type, router.query.planId]);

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

    if (viewMode === 'all' && planFilter) nextQuery.planId = planFilter;
    else delete nextQuery.planId;

    if (sourceFilter) nextQuery.source = sourceFilter;
    else delete nextQuery.source;
    delete nextQuery.tool;
    delete nextQuery.type;

    if (assigneeFilter) nextQuery.assignee = assigneeFilter;
    else delete nextQuery.assignee;

    if (importanceFilter) nextQuery.importance = importanceFilter;
    else delete nextQuery.importance;

    if (dateRange.from) nextQuery.start = dateRange.from;
    else delete nextQuery.start;

    if (dateRange.to) nextQuery.end = dateRange.to;
    else delete nextQuery.end;

    const currentStr = JSON.stringify(router.query);
    const nextStr = JSON.stringify(nextQuery);
    if (currentStr !== nextStr) {
      router.replace({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, viewHydrated, search, statusFilter, deptFilter, planFilter, sourceFilter, assigneeFilter, importanceFilter, dateRange.from, dateRange.to]);

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

  const taskStatusValues = new Set(['completed', 'in_progress', 'not_started', 'overdue']);
  const sheetFilters: planService.SheetFilterParams = useMemo(
    () => ({
      q: search.trim() || undefined,
      planId: planFilter || undefined,
      departmentId: deptFilter || undefined,
      source: sourceFilter || undefined,
      assignee: assigneeFilter || undefined,
      importance: importanceFilter || undefined,
      status: statusFilter && taskStatusValues.has(statusFilter) ? statusFilter : undefined,
      start: dateRange.from || undefined,
      end: dateRange.to || undefined,
      page: sheetPage,
      limit: 6,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, planFilter, deptFilter, sourceFilter, assigneeFilter, importanceFilter, statusFilter, dateRange.from, dateRange.to, sheetPage]
  );

  const {
    data: workspaceSheet,
    isLoading: isLoadingSheet,
    isFetching: isFetchingSheet,
    isError: isErrorSheet,
  } = usePlanSheet(
    null,
    sheetFilters,
    isAuthenticated && (viewMode === 'all' || Boolean(sourceFilter) || Boolean(statusFilter))
  );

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

  const departmentOptions = useMemo(() => {
    const map = new Map<string, string>();
    (Array.isArray(departments) ? departments : []).forEach((d: any) => {
      if (d?.id && d?.name && d.name.trim() !== '' && d.name.trim() !== '—') {
        map.set(d.id, d.name);
      }
    });
    (workspaceSheet?.plans ?? []).forEach((p: any) => {
      if (p?.departmentId && p?.departmentName && p.departmentName.trim() !== '' && p.departmentName.trim() !== '—') {
        map.set(p.departmentId, p.departmentName);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [departments, workspaceSheet?.plans]);

  const planOptions = useMemo(() => {
    const map = new Map<string, string>();
    const available = Array.isArray(workspaceSheet?.availablePlans)
      ? workspaceSheet.availablePlans
      : workspaceSheet?.plans ?? [];
    available.forEach((p: any) => {
      if (p?.id && p?.name) map.set(p.id, p.name);
    });
    if (map.size === 0) {
      (toolRuns ?? []).forEach((run: any) => {
        const id = run.plan?.id || run.id;
        const name = run.plan?.name || run.title;
        if (id && name) map.set(id, name);
      });
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [workspaceSheet?.availablePlans, workspaceSheet?.plans, toolRuns]);

  const filterConfigs: FilterItemConfig[] = useMemo(() => {
    const list: FilterItemConfig[] = [];

    if (viewMode === 'all') {
      if (departmentOptions.length > 0) {
        list.push({
          key: 'departmentId',
          label: 'القسم',
          type: 'select',
          icon: Building2,
          isAllOptionLabel: 'كل الأقسام',
          options: departmentOptions,
          searchThreshold: 5,
        });
      }

      list.push(sourceFilterConfig);

      if (planOptions.length > 0) {
        list.push({
          key: 'planId',
          label: 'الخطة',
          type: 'select',
          icon: Briefcase,
          isAllOptionLabel: 'جميع الخطط',
          options: planOptions,
          searchThreshold: 5,
        });
      }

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

      list.push({
        key: 'dateRange',
        label: 'نطاق التاريخ',
        type: 'date-range',
      });

      return list;
    }

    list.push({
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
    });

    if (departmentOptions.length > 0) {
      list.push({
        key: 'departmentId',
        label: 'القسم',
        type: 'select',
        icon: Building2,
        isAllOptionLabel: 'كل الأقسام',
        options: departmentOptions,
        searchThreshold: 5,
      });
    }

    list.push(sourceFilterConfig);

    list.push({
      key: 'dateRange',
      label: 'نطاق التاريخ',
      type: 'date-range',
    });

    return list;
  }, [departmentOptions, planOptions, sourceFilterConfig, viewMode, memberOptions]);

  const currentFilterValues: FilterValues = useMemo(
    () => ({
      status: statusFilter,
      departmentId: deptFilter,
      source: sourceFilter,
      dateRange,
      ...(viewMode === 'all' ? { planId: planFilter, assignee: assigneeFilter, importance: importanceFilter } : {}),
    }),
    [statusFilter, deptFilter, planFilter, sourceFilter, dateRange, assigneeFilter, importanceFilter, viewMode]
  );

  const handleFilterChange = (key: string, val: any) => {
    setSheetPage(1);
    if (key === 'status') setStatusFilter(val || '');
    else if (key === 'departmentId') setDeptFilter(val || '');
    else if (key === 'planId') setPlanFilter(val || '');
    else if (key === 'source' || key === 'toolSlug') setSourceFilter(val || '');
    else if (key === 'assignee') setAssigneeFilter(val || '');
    else if (key === 'importance') setImportanceFilter(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleClearAll = () => {
    setSheetPage(1);
    setSearch('');
    setStatusFilter('');
    setDeptFilter('');
    setPlanFilter('');
    setSourceFilter('');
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

  const planSourcesById = useMemo(() => {
    const map = new Map<string, Set<string>>();
    (workspaceSheet?.rows || []).forEach((r: any) => {
      const keys = [r.planId, r.sourceRun?.id, r.sourceRunId, r.projectId].filter(Boolean);
      const src = (r.sourceType === 'custom' ? 'custom' : r.source || r.toolSlug || r.referenceType || '').toLowerCase();
      if (!src) return;
      const customKey =
        src === 'custom' && r.referenceDetail
          ? `custom:${String(r.referenceDetail).trim().replace(/\s+/g, ' ').toLowerCase()}`
          : null;
      keys.forEach((k: string) => {
        if (!map.has(k)) map.set(k, new Set());
        map.get(k)!.add(src);
        if (customKey) map.get(k)!.add(customKey);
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
      if (sourceFilter) {
        const targetId = run.plan?.id || run.id;
        const sheetSources = planSourcesById.get(targetId) || planSourcesById.get(run.id);
        const runGoalSources: string[] = Array.isArray((run as any).goalSources)
          ? (run as any).goalSources
          : [run.toolSlug];
        const matchesSource =
          run.toolSlug === sourceFilter ||
          runGoalSources.includes(sourceFilter) ||
          Boolean(sheetSources && sheetSources.has(sourceFilter.toLowerCase()));
        if (!matchesSource) {
          return false;
        }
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
  }, [toolRuns, statusFilter, planStatusesById, planSourcesById, workspaceSheet?.rows, sourceFilter, deptFilter, search, dateRange.from, dateRange.to]);

  const filteredProjects = useMemo(() => {
    if (!projects) return [];
    if (sourceFilter && sourceFilter !== 'feasibility-study') {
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
  }, [projects, sourceFilter, statusFilter, planStatusesById, workspaceSheet?.rows, search]);

  const totalCount = (projects?.length ?? 0) + (toolRuns?.length ?? 0);
  const totalFilteredCount = filteredProjects.length + filteredToolRuns.length;

  const showFilterBar = !isLoading && !isLoadingRuns && totalCount > 0;
  const filterBarNode = showFilterBar ? (
    <FilterBar
      className={viewMode === 'all' ? '!mb-0' : '!mb-0'}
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
  ) : null;

  return (
    <DashboardLayout>
      <Head>
        <title>الخطط التشغيلية - Feasibility Suite</title>
      </Head>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Briefcase className="text-emerald-600" /> الخطط التشغيلية
          </h1>
          <p className="text-gray-500 text-sm mt-1">أدر الخطط التشغيلية التابعة للأقسام وتابع نسبة إنجازها.</p>
        </div>
      </div>

      {/* شريط البحث والفلاتر — في وضع البطاقات يُثبَّت هنا، وفي وضع جميع الخطط يُثبَّت مع بطاقات الملخص داخل AllPlansSheet */}
      {filterBarNode && viewMode !== 'all' && (
        <div className="md:sticky md:top-16 z-30 -mx-4 px-4 md:-mx-8 md:px-8 pt-2 pb-3 mb-4 bg-gray-50/95 backdrop-blur-md border-b border-gray-200/70">
          {filterBarNode}
        </div>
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
          stickyHeader={filterBarNode}
          filterResetKey={[
            search,
            statusFilter,
            deptFilter,
            planFilter,
            sourceFilter,
            assigneeFilter,
            importanceFilter,
            dateRange.from || '',
            dateRange.to || '',
          ].join('|')}
          hasActiveFilters={Boolean(
            search.trim() ||
              statusFilter ||
              deptFilter ||
              planFilter ||
              sourceFilter ||
              assigneeFilter ||
              importanceFilter ||
              dateRange.from ||
              dateRange.to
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
