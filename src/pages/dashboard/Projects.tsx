import React, { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { useProjects, useDeleteProject } from '@/hooks/useProjects';
import { useToolRuns, useDeleteToolRun } from '@/hooks/useToolRuns';
import { useDepartments } from '@/hooks/useDepartments';
import { useEnabledTools } from '@/hooks/useEnabledTools';
import { getAvailableTools } from '@/config/tools.registry';
import { ToolRunCard } from '@/components/dashboard/ToolRunCard';
import { ProjectCard, ProjectCardSkeleton } from '@/components/dashboard/ProjectCard';
import { useAuth } from '@/context/AuthContext';
import { formatDate as formatLatnDate, formatNumber } from '@/utils/formatters';
import {
  Plus, FileText, Edit2, Trash2, AlertCircle,
  Save, Loader2, Info, TrendingUp, Calendar, DollarSign,
  Building2, Briefcase, Cpu, Wrench, BarChart3, Eye,
  MapPin, Clock, Sparkles, ChevronLeft, Filter, ChevronDown, Check,
  CheckCircle2, RotateCcw
} from 'lucide-react';
import axios from '@/lib/axios';
import { toast } from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { FilterBar, FilterItemConfig, FilterValues, useSourceFilterConfig } from '@/components/ui/filters';

// ProjectCard and ProjectCardSkeleton are imported from @/components/dashboard/ProjectCard

// ─── Main Projects Page ─────────────────────────────────────────
export default function Projects() {
  const { data: projects, isLoading, isError } = useProjects();
  const { mutate: deleteProject } = useDeleteProject();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const router = useRouter();

  // ── تحليلات الأدوات المحفوظة ─────────────────────────────
  // لوحة واحدة تجمع مخرجات كل الأدوات، لا دراسات الجدوى وحدها.
  const { isAuthenticated } = useAuth();
  const { data: toolRuns, isLoading: isLoadingRuns } = useToolRuns({ enabled: isAuthenticated });
  const { mutate: deleteToolRun } = useDeleteToolRun();
  const [deleteRunId, setDeleteRunId] = useState<string | null>(null);

  const { data: departments } = useDepartments();

  // ── Filters State ────────────────────────────────────────
  const [search, setSearch] = useState(() => (typeof router.query.search === 'string' ? router.query.search : ''));
  const [statusFilter, setStatusFilter] = useState(() => (typeof router.query.status === 'string' ? router.query.status : ''));
  const [deptFilter, setDeptFilter] = useState(() => (typeof router.query.department === 'string' ? router.query.department : ''));
  const [sourceFilter, setSourceFilter] = useState(() => {
    if (typeof router.query.source === 'string') return router.query.source;
    if (typeof router.query.tool === 'string') return router.query.tool;
    if (typeof router.query.type === 'string') return router.query.type;
    return '';
  });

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.source, router.query.tool, router.query.type]);

  // Sync to URL
  useEffect(() => {
    if (!router.isReady) return;
    const nextQuery: Record<string, any> = { ...router.query };

    if (search.trim()) nextQuery.search = search.trim();
    else delete nextQuery.search;

    if (statusFilter) nextQuery.status = statusFilter;
    else delete nextQuery.status;

    if (deptFilter) nextQuery.department = deptFilter;
    else delete nextQuery.department;

    if (sourceFilter) nextQuery.source = sourceFilter;
    else delete nextQuery.source;
    delete nextQuery.tool;
    delete nextQuery.type;

    router.push({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
  }, [search, statusFilter, deptFilter, sourceFilter]);

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

  const filterConfigs: FilterItemConfig[] = useMemo(() => {
    const list: FilterItemConfig[] = [
      {
        key: 'status',
        label: 'الحالة',
        type: 'select',
        icon: CheckCircle2,
        isAllOptionLabel: 'كل الحالات',
        options: [
          { value: 'excellent', label: 'مجدي ممتاز', dotColor: '#10B981' },
          { value: 'good', label: 'مجدي جيد', dotColor: '#1A4BE6' },
          { value: 'caution', label: 'يحتاج مراجعة', dotColor: '#EF4444' },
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

    list.push(sourceFilterConfig);

    return list;
  }, [departments, sourceFilterConfig]);

  const currentFilterValues: FilterValues = useMemo(
    () => ({
      status: statusFilter,
      departmentId: deptFilter,
      source: sourceFilter,
    }),
    [statusFilter, deptFilter, sourceFilter]
  );

  const handleFilterChange = (key: string, val: any) => {
    if (key === 'status') setStatusFilter(val || '');
    else if (key === 'departmentId') setDeptFilter(val || '');
    else if (key === 'source' || key === 'toolSlug') setSourceFilter(val || '');
  };

  const handleClearAll = () => {
    setSearch('');
    setStatusFilter('');
    setDeptFilter('');
    setSourceFilter('');
  };

  const filteredToolRuns = React.useMemo(() => {
    if (!toolRuns) return [];
    
    return toolRuns.filter((run) => {
      if (sourceFilter) {
        const runGoalSources: string[] = Array.isArray((run as any).goalSources)
          ? (run as any).goalSources
          : [run.toolSlug];
        if (run.toolSlug !== sourceFilter && !runGoalSources.includes(sourceFilter)) {
          return false;
        }
      }
      if (deptFilter && run.department?.id !== deptFilter && (run as any).departmentId !== deptFilter && (run.plan as any)?.departmentId !== deptFilter) {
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
  }, [toolRuns, sourceFilter, deptFilter, search]);

  const filteredProjects = React.useMemo(() => {
    if (!projects) return [];
    if (sourceFilter && sourceFilter !== 'feasibility-study') {
      return [];
    }
    
    return projects.filter((p) => {
      if (statusFilter) {
        const s = String((p as any).status || '');
        if (statusFilter === 'excellent' && !s.includes('ممتاز')) return false;
        if (statusFilter === 'good' && !s.includes('جيد')) return false;
        if (statusFilter === 'caution' && (s.includes('ممتاز') || s.includes('جيد'))) return false;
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
  }, [projects, sourceFilter, statusFilter, search]);

  // Unsaved project handling
  const [unsavedData, setUnsavedData] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    const savedData = sessionStorage.getItem('feasibilityToolData');
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        if (parsed?.projectInfo?.projectName) {
          setUnsavedData(parsed);
        }
      } catch (e) {}
    }
  }, []);

  const showUnsaved = (!sourceFilter || sourceFilter === 'feasibility-study') && !deptFilter && !!unsavedData;

  const handleSaveUnsaved = async () => {
    try {
      setIsSaving(true);
      
      const desc = unsavedData?.projectInfo?.description || '';
      const validDesc = desc.length >= 10 ? desc : (desc + ' (تم إنشاء هذا المشروع من خلال الأداة).');
      const capital = Number(unsavedData?.financialData?.initialCapital);
      
      const payload = {
        name: unsavedData?.projectInfo?.projectName || unsavedData?.projectDetails?.projectName || 'مشروع جديد',
        industry: unsavedData?.projectInfo?.activityType || 'آخر',
        location: 'غير محدد',
        targetCapital: capital > 0 ? capital : 1000,
        durationYears: 3,
        description: validDesc,
        financialInputs: {
          monthlyOperatingCosts: Number(unsavedData?.financialData?.monthlyOperatingCosts) || 0,
          expectedMonthlyRevenue: Number(unsavedData?.financialData?.expectedMonthlyRevenue) || 0
        }
      };

      await axios.post('/projects', payload);
      
      toast.success('تم حفظ دراسة الجدوى بنجاح! 🎉');
      sessionStorage.removeItem('feasibilityToolData');
      sessionStorage.removeItem('feasibilityToolStep');
      setUnsavedData(null);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    } catch (error: any) {
      console.error('Save error:', error.response?.data || error.message);
      toast.error('حدث خطأ أثناء حفظ دراسة الجدوى. حاول مرة أخرى.');
    } finally {
      setIsSaving(false);
    }
  };

  /** إجمالي ما يظهر في الشبكة — مشاريع + تحليلات + مسودة */
  const totalCount = (projects?.length ?? 0) + (toolRuns?.length ?? 0) + (unsavedData ? 1 : 0);
  const totalFilteredCount = filteredProjects.length + filteredToolRuns.length + (showUnsaved ? 1 : 0);

  const handleDeleteRun = () => {
    if (deleteRunId) {
      deleteToolRun(deleteRunId);
      setDeleteRunId(null);
    }
  };

  const handleDelete = () => {
    if (deleteId) {
      if (deleteId === 'draft') {
        sessionStorage.removeItem('feasibilityToolData');
        sessionStorage.removeItem('feasibilityToolStep');
        setUnsavedData(null);
        setDeleteId(null);
        toast.success('تم حذف المسودة بنجاح');
      } else {
        deleteProject(deleteId);
        setDeleteId(null);
      }
    }
  };

  return (
    <DashboardLayout>
      <Head>
        <title>مشاريعي - Enterplan</title>
      </Head>

      {/* ── Page Header ─────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl text-white shadow-lg shadow-blue-500/20">
              <Sparkles size={22} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">مشاريعي</h1>
          </div>
          <p className="text-gray-500 text-sm mr-12">كل ما أنتجته أدوات المنصة داخل مساحة عملك — في مكان واحد</p>
        </div>
      </div>

      {/* ── Filters Bar ────────────────────────────────── */}
      {!isLoading && !isLoadingRuns && totalCount > 0 && (
        <FilterBar
          filters={filterConfigs}
          values={currentFilterValues}
          onChange={handleFilterChange}
          onClearAll={handleClearAll}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="ابحث في المشاريع والتحليلات..."
          totalResults={totalFilteredCount}
          resultsLabel="مشروع وتحليل"
          isLoading={isLoading || isLoadingRuns}
        />
      )}

      {/* ── Error Banner ───────────────────────────────── */}
      {isError && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex items-center gap-3 mb-8">
          <div className="bg-red-100 p-2 rounded-lg">
            <AlertCircle size={20} />
          </div>
          <p className="font-medium">حدث خطأ أثناء جلب المشاريع. يرجى المحاولة مرة أخرى.</p>
        </div>
      )}

      {/* ── Loading State ──────────────────────────────── */}
      {isLoading || isLoadingRuns ? (
        <div className="dashboard-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <ProjectCardSkeleton key={i} index={i} />
          ))}
        </div>
      ) : totalCount === 0 ? (
        /* ── Empty State ───────────────────────────────── */
        <div className="bg-white rounded-3xl border-2 border-dashed border-gray-200 p-12 text-center flex flex-col items-center justify-center relative overflow-hidden">
          {/* Decorative background */}
          <div className="absolute inset-0 bg-gradient-to-br from-blue-50/30 via-transparent to-indigo-50/30" />
          
          <div className="relative z-10">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-600 rounded-2xl flex items-center justify-center mb-6 mx-auto shadow-lg shadow-blue-100/50 rotate-3">
              <FileText size={36} />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">لا توجد أعمال محفوظة بعد</h3>
            <p className="text-gray-500 mb-8 max-w-md leading-relaxed">
              كل تحليل تنتجه أي أداة يُحفظ هنا تلقائياً. ابدأ بأداة وسيظهر عملك في هذه الصفحة.
            </p>
            <Link 
              href="/tools" 
              className="inline-flex items-center gap-2 bg-gradient-to-l from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-8 py-3.5 rounded-xl font-semibold transition-all shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40 hover:-translate-y-0.5"
            >
              <Plus size={20} />
              استعرض الأدوات
            </Link>
          </div>
        </div>
      ) : totalFilteredCount === 0 ? (
        /* ── Empty Filter State ───────────────────────────────── */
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
        /* ── Projects Grid ─────────────────────────────── */
        <div className="dashboard-grid grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* Draft Project (if any) */}
          {showUnsaved && (
             <ProjectCard
                key="unsaved-draft-project"
                project={{
                  id: 'draft',
                  name: unsavedData?.projectInfo?.projectName || unsavedData?.projectDetails?.projectName || 'مشروع غير مسمى',
                  industry: unsavedData?.projectInfo?.activityType || 'غير محدد',
                  targetCapital: unsavedData?.financialData?.initialCapital || 0,
                  createdAt: Date.now(),
                }}
                isDraft={true}
                onSaveDraft={handleSaveUnsaved}
                isSavingDraft={isSaving}
                onDelete={() => setDeleteId('draft')}
                index={0}
             />
          )}

          {/* تحليلات الأدوات المحفوظة — أحدثها أولاً */}
          {filteredToolRuns.map((run, index) => (
            <ToolRunCard
              key={run.id}
              run={run}
              onDelete={(id) => setDeleteRunId(id)}
              index={showUnsaved ? index + 1 : index}
            />
          ))}

          {/* Saved Projects */}
          {filteredProjects.map((project: any, index: number) => (
            <ProjectCard
              key={project.id}
              project={project}
              onDelete={(id) => setDeleteId(id)}
              index={filteredToolRuns.length + (showUnsaved ? 1 : 0) + index}
            />
          ))}
        </div>
      )}

      {/* ── تأكيد حذف تحليل أداة ───────────────────────── */}
      {deleteRunId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[2px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteRunId(null);
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-w-[380px] w-full max-h-[90dvh] overflow-y-auto p-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mb-5 rotate-3">
              <Trash2 size={26} />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">حذف هذا التحليل؟</h3>
            <p className="text-gray-500 mb-7 leading-relaxed">
              سيُحذف التحليل من لوحة تحكّم مساحة عملك نهائياً، ولن يتمكّن أعضاء
              فريقك من الاطّلاع عليه بعد ذلك.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteRunId(null)}
                className="min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleDeleteRun}
                className="min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl font-medium text-white bg-gradient-to-l from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 transition-all shadow-lg shadow-red-500/25"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ──────────────────── */}
      {deleteId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[2px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteId(null);
          }}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] max-w-[380px] w-full max-h-[90dvh] overflow-y-auto p-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mb-5 rotate-3">
              <Trash2 size={26} />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">هل أنت متأكد من الحذف؟</h3>
            <p className="text-gray-500 mb-7 leading-relaxed">
              سيتم حذف هذا المشروع وكافة البيانات والتقارير المرتبطة به نهائياً ولا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex justify-end gap-3">
              <button 
                type="button"
                onClick={() => setDeleteId(null)}
                className="min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
              >
                إلغاء
              </button>
              <button 
                type="button"
                onClick={handleDelete}
                className="min-h-[44px] sm:min-h-0 px-5 py-2.5 rounded-xl font-medium text-white bg-gradient-to-l from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 transition-all shadow-lg shadow-red-500/25"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

    </DashboardLayout>
  );
}
