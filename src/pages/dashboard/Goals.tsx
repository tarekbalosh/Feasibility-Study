import React, { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useDepartments } from '@/hooks/useDepartments';
import { useOrgMembers } from '@/hooks/useOrg';
import {
  useWorkspaceGoals,
  useCreateWorkspaceGoal,
  useUpdateWorkspaceGoal,
  useDeleteWorkspaceGoal,
  useCreateWorkspaceTask,
  exportGoalsExcel,
  type UnifiedGoalItem,
  type UnifiedPlanOption,
  type CreateGoalPayload,
} from '@/services/goalsTasks.service';
import { TaskFormModal, type TaskFormData } from '@/components/tasks/TaskFormModal';
import { GoalFormModal, type GoalFormPayload } from '@/components/plans/GoalFormModal';
import {
  FilterBar,
  type FilterItemConfig,
  type FilterValues,
  type DateRangeValue,
  useSourceFilterConfig,
} from '@/components/ui/filters';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formatDate, formatNumber } from '@/utils/formatters';
import { toast } from 'react-hot-toast';
import {
  Target,
  Plus,
  Download,
  LayoutGrid,
  Table2,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Circle,
  Pencil,
  Trash2,
  ExternalLink,
  X,
  Loader2,
  ListChecks,
  User,
  Calendar,
  AlertCircle,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';

// ——————————————————————————————————————————————
// Badge & Formatting Helpers
// ——————————————————————————————————————————————

const SOURCE_BADGES: Record<string, { label: string; className: string }> = {
  management: {
    label: 'الإدارة',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  kpi: {
    label: 'KPI',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  custom: {
    label: 'مخصص',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  swot: {
    label: 'تحليل SWOT',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  pest: {
    label: 'تحليل PEST',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  pestel: {
    label: 'تحليل PEST',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  porter: {
    label: 'تحليل قوى بورتر',
    className: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  'feasibility-study': {
    label: 'دراسة الجدوى',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
};

export function renderGoalSourceBadge(goal: {
  source: string;
  sourceType: string;
  referenceDetail?: string | null;
  sourceRun?: { id: string; title: string; toolSlug: string } | null;
}) {
  const key = (goal.sourceType === 'custom' ? 'custom' : goal.source || 'swot').toLowerCase();
  const meta = SOURCE_BADGES[key] || {
    label: key.toUpperCase(),
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  };

  const runHref =
    goal.sourceRun && goal.sourceType === 'tool'
      ? goal.sourceRun.toolSlug === 'swot'
        ? `/tools/swot/${goal.sourceRun.id}/strategies`
        : `/tools/${goal.sourceRun.toolSlug}?runId=${goal.sourceRun.id}`
      : null;

  return (
    <div className="flex flex-col items-start gap-1 max-w-[180px]">
      {runHref ? (
        <Link
          href={runHref}
          onClick={(e) => e.stopPropagation()}
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${meta.className} hover:opacity-85 transition-opacity`}
          title="فتح التحليل الأصلي"
        >
          <span>{meta.label}</span>
          <ExternalLink size={10} />
        </Link>
      ) : (
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${meta.className}`}
        >
          {meta.label}
        </span>
      )}
      {goal.referenceDetail ? (
        <span
          className="text-[11px] text-slate-500 truncate max-w-full"
          title={goal.referenceDetail}
        >
          {goal.referenceDetail}
        </span>
      ) : null}
    </div>
  );
}

const GOAL_STATUS_META: Record<
  'completed' | 'in_progress' | 'not_started',
  { label: string; badgeClass: string; dotColor: string }
> = {
  completed: {
    label: 'مكتمل',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: '#10B981',
  },
  in_progress: {
    label: 'قيد التنفيذ',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotColor: '#3B82F6',
  },
  not_started: {
    label: 'لم يبدأ',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    dotColor: '#94A3B8',
  },
};

const TASK_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  completed: { label: 'أُنجزت', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  in_progress: { label: 'قيد الإنجاز', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  overdue: { label: 'متأخرة', className: 'bg-red-50 text-red-700 border-red-200' },
  not_started: { label: 'لم تبدأ', className: 'bg-slate-100 text-slate-600 border-slate-200' },
};

// ——————————————————————————————————————————————
// Goal Details Modal (Shows Goal tasks, progress & "فتح الخطة")
// ——————————————————————————————————————————————

interface GoalDetailDrawerProps {
  goal: UnifiedGoalItem | null;
  onClose: () => void;
  onEdit: (goal: UnifiedGoalItem) => void;
  onDelete: (goal: UnifiedGoalItem) => void;
  onAddTask: (goal: UnifiedGoalItem) => void;
}

const GoalDetailsModal: React.FC<GoalDetailDrawerProps> = ({
  goal,
  onClose,
  onEdit,
  onDelete,
  onAddTask,
}) => {
  if (!goal) return null;

  const statusMeta = GOAL_STATUS_META[goal.status] || GOAL_STATUS_META.not_started;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center font-black text-sm shrink-0">
              #{formatNumber(goal.goalNumber)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.badgeClass}`}
                >
                  {statusMeta.label}
                </span>
                <span className="text-xs text-slate-400">
                  تاريخ الإنشاء: {formatDate(goal.createdAt)}
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900 leading-snug">{goal.title}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <span className="text-[11px] text-slate-400 block mb-1">مرجع الهدف</span>
              {renderGoalSourceBadge(goal)}
            </div>
            <div>
              <span className="text-[11px] text-slate-400 block mb-1">الخطة التابع لها</span>
              <Link
                href={`/dashboard/plans/${goal.planId}`}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
              >
                <Briefcase size={13} />
                <span className="truncate">{goal.planName}</span>
              </Link>
            </div>
            {goal.departmentName && (
              <div>
                <span className="text-[11px] text-slate-400 block mb-1">القسم</span>
                <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
                  <Building2 size={13} className="text-slate-400" />
                  {goal.departmentName}
                </span>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700">نسبة إنجاز الهدف</span>
              <span className="text-sm font-black text-emerald-700">
                {formatNumber(goal.progress)}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, goal.progress))}%` }}
              />
            </div>
            <div className="flex items-center justify-between mt-2 text-[11px] text-slate-500">
              <span>إجمالي المهام: {formatNumber(goal.tasksCount)}</span>
              <span>المهام المنجزة: {formatNumber(goal.tasksDone)}</span>
            </div>
          </div>

          {/* Tasks List */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ListChecks size={16} className="text-emerald-600" />
                <span>مهام الهدف ({formatNumber(goal.tasks.length)})</span>
              </h4>
              <button
                type="button"
                onClick={() => onAddTask(goal)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
              >
                <Plus size={13} />
                <span>إضافة مهمة لهذا الهدف</span>
              </button>
            </div>

            {goal.tasks.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <p className="text-xs text-slate-500 mb-2">لا توجد مهام مسجلة تحت هذا الهدف حتى الآن.</p>
                <button
                  type="button"
                  onClick={() => onAddTask(goal)}
                  className="text-xs font-bold text-indigo-600 hover:underline"
                >
                  + أضف أول مهمة الآن
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {goal.tasks.map((t) => {
                  const stBadge = TASK_STATUS_BADGE[t.status] || TASK_STATUS_BADGE.not_started;
                  return (
                    <div
                      key={t.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-slate-900 truncate">{t.title}</p>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${stBadge.className}`}
                          >
                            {stBadge.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <User size={12} className="text-slate-400" />
                            {t.assigneeName || '—'}
                          </span>
                          {t.dueDate && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar size={12} className="text-slate-400" />
                              {formatDate(t.dueDate)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full"
                            style={{ width: `${t.progress}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-700 w-9 text-left">
                          {formatNumber(t.progress)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {goal.canEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(goal);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
              >
                <Pencil size={13} />
                <span>تعديل</span>
              </button>
            )}
            {goal.canDelete && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete(goal);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 transition-colors"
              >
                <Trash2 size={13} />
                <span>حذف</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/dashboard/plans/${goal.planId}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-xs"
            >
              <ExternalLink size={13} />
              <span>فتح الخطة</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ——————————————————————————————————————————————
// Main Page: /dashboard/Goals
// ——————————————————————————————————————————————

const GOALS_PAGE_SIZE = 30;

export default function GoalsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { workspace, isLoading: wsLoading } = useWorkspace();
  const isSessionReady = isAuthenticated && !authLoading && !wsLoading && Boolean(workspace?.id);
  const { data: departments = [] } = useDepartments();
  const { data: orgMembers } = useOrgMembers(isSessionReady);

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeValue>({});
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<UnifiedGoalItem | null>(null);
  const [selectedGoal, setSelectedGoal] = useState<UnifiedGoalItem | null>(null);
  const [taskTargetGoal, setTaskTargetGoal] = useState<UnifiedGoalItem | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<UnifiedGoalItem | null>(null);
  const createTaskMut = useCreateWorkspaceTask();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const membersList = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email?: string; role?: string }>();
    (Array.isArray(orgMembers) ? orgMembers : []).forEach((m: any) => {
      const name = m.name || m.user?.name || m.email;
      if (m.id && name) {
        map.set(m.id, { id: m.id, name, email: m.email || m.user?.email, role: m.role });
      }
    });
    return Array.from(map.values());
  }, [orgMembers]);

  // Sync initial URL query filters
  useEffect(() => {
    if (!router.isReady) return;
    if (typeof router.query.source === 'string') setSourceFilter(router.query.source);
    if (typeof router.query.planId === 'string') setPlanFilter(router.query.planId);
    if (typeof router.query.departmentId === 'string') setDeptFilter(router.query.departmentId);
    if (typeof router.query.status === 'string') setStatusFilter(router.query.status);
    if (router.query.action === 'new') setModalOpen(true);
  }, [router.isReady, router.query]);

  const queryParams = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      source: sourceFilter || undefined,
      planId: planFilter || undefined,
      departmentId: deptFilter || undefined,
      status: statusFilter || undefined,
      start: dateRange.from || undefined,
      end: dateRange.to || undefined,
      page,
      limit: GOALS_PAGE_SIZE,
    }),
    [debouncedSearch, sourceFilter, planFilter, deptFilter, statusFilter, dateRange.from, dateRange.to, page]
  );

  const {
    data,
    isLoading,
    isFetching,
    isPlaceholderData,
    isError,
    refetch,
  } = useWorkspaceGoals(queryParams, isSessionReady);
  const createGoalMut = useCreateWorkspaceGoal();
  const updateGoalMut = useUpdateWorkspaceGoal();
  const deleteGoalMut = useDeleteWorkspaceGoal();

  const goals = data?.goals ?? [];
  const totalGoals = data?.total ?? goals.length;
  const totalPages = Math.max(1, Math.ceil(totalGoals / GOALS_PAGE_SIZE));
  const plans = data?.plans ?? [];
  const hasDepartments = Boolean(data?.hasDepartments || departments.length > 0);

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

  const filterConfigs: FilterItemConfig[] = useMemo(() => {
    const list: FilterItemConfig[] = [
      sourceFilterConfig,
      {
        key: 'planId',
        label: 'الخطة',
        type: 'select',
        icon: Briefcase,
        isAllOptionLabel: 'جميع الخطط',
        options: plans.map((p) => ({ value: p.id, label: p.name })),
        searchThreshold: 5,
      },
    ];

    if (hasDepartments && departments.length > 0) {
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
      key: 'status',
      label: 'الحالة',
      type: 'select',
      icon: CheckCircle2,
      isAllOptionLabel: 'كل الحالات',
      options: [
        { value: 'completed', label: 'مكتمل', dotColor: '#10B981' },
        { value: 'in_progress', label: 'قيد التنفيذ', dotColor: '#3B82F6' },
        { value: 'not_started', label: 'لم يبدأ', dotColor: '#94A3B8' },
      ],
    });

    list.push({
      key: 'dateRange',
      label: 'نطاق التاريخ',
      type: 'date-range',
    });

    return list;
  }, [sourceFilterConfig, plans, hasDepartments, departments]);

  const filterValues: FilterValues = useMemo(
    () => ({
      source: sourceFilter,
      planId: planFilter,
      departmentId: deptFilter,
      status: statusFilter,
      dateRange,
    }),
    [sourceFilter, planFilter, deptFilter, statusFilter, dateRange]
  );

  const handleFilterChange = (key: string, val: any) => {
    setPage(1);
    if (key === 'source') setSourceFilter(val || '');
    else if (key === 'planId') setPlanFilter(val || '');
    else if (key === 'departmentId') setDeptFilter(val || '');
    else if (key === 'status') setStatusFilter(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleClearAll = () => {
    setPage(1);
    setSearch('');
    setDebouncedSearch('');
    setSourceFilter('');
    setPlanFilter('');
    setDeptFilter('');
    setStatusFilter('');
    setDateRange({});
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const blob = await exportGoalsExcel(queryParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `إدارة-الأهداف-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('تم تصدير الأهداف إلى Excel بنجاح');
    } catch {
      toast.error('تعذّر تصدير ملف Excel');
    } finally {
      setExporting(false);
    }
  };

  const handleSaveGoal = async (payload: GoalFormPayload) => {
    try {
      const apiPayload: CreateGoalPayload = {
        planId: payload.planId,
        newPlanName: payload.newPlanName,
        departmentId: payload.departmentId ?? null,
        title: payload.title,
        source: payload.source,
        sourceType: payload.sourceType,
        toolSlug: payload.toolSlug,
        referenceType: payload.referenceType,
        referenceDetail: payload.referenceDetail,
        startDate: payload.startDate ?? null,
        dueDate: payload.dueDate ?? null,
      };
      if (editingGoal) {
        await updateGoalMut.mutateAsync({ id: editingGoal.id, payload: apiPayload });
        toast.success('تم تحديث الهدف بنجاح');
      } else {
        await createGoalMut.mutateAsync(apiPayload);
        toast.success('تم إضافة الهدف وربطه بالخطة بنجاح');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'حدث خطأ أثناء حفظ الهدف';
      toast.error(msg);
      throw err;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingGoal) return;
    try {
      await deleteGoalMut.mutateAsync(deletingGoal.id);
      toast.success('تم حذف الهدف بنجاح');
      setDeletingGoal(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'تعذّر حذف الهدف');
    }
  };

  return (
    <DashboardLayout>
      <Head>
        <title>إدارة الأهداف | جدوى</title>
      </Head>

      <div className="space-y-6" dir="rtl">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <Target size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">سجل الأهداف</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {formatNumber(data?.total ?? 0)} هدف
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                متوسط الإنجاز العام: {formatNumber(data?.summary?.avgProgress ?? 0)}%
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* View Toggle (Table / Cards) */}
            <div
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200"
              role="group"
              aria-label="تبديل طريقة العرض"
            >
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 size={14} />
                <span>جدول</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid size={14} />
                <span>بطاقات</span>
              </button>
            </div>

            {/* Export to Excel */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || goals.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-emerald-700 bg-white border border-emerald-300 hover:bg-emerald-50 disabled:opacity-50 transition-colors"
            >
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              <span>تصدير إلى Excel</span>
            </button>

            {/* Add Goal Button */}
            <button
              type="button"
              onClick={() => {
                setEditingGoal(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-xs"
            >
              <Plus size={16} />
              <span>إضافة هدف</span>
            </button>
          </div>
        </div>

        {/* FilterBar (مثبّت في الأعلى عند التمرير) */}
        <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-sm p-3 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <FilterBar
            filters={filterConfigs}
            values={filterValues}
            onChange={handleFilterChange}
            onClearAll={handleClearAll}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="ابحث في نص الهدف، المرجع، أو الخطة..."
            totalResults={totalGoals}
            resultsLabel="هدف"
            isLoading={isFetching}
            className="mb-0!"
          />
        </div>

        {/* Content: Skeleton / Error / Empty / Table or Cards */}
        {!isSessionReady || (isLoading && !data) ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden" aria-busy="true" aria-label="جاري تحميل الأهداف">
            <div className="h-11 bg-emerald-800/90" />
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-3 px-4 py-4 items-center animate-pulse">
                  <div className="col-span-1 h-4 bg-slate-200 rounded-md" />
                  <div className="col-span-4 h-4 bg-slate-200 rounded-md" />
                  <div className="col-span-2 h-6 bg-slate-100 rounded-lg" />
                  <div className="col-span-2 h-4 bg-slate-100 rounded-md" />
                  <div className="col-span-2 h-4 bg-slate-200 rounded-full" />
                  <div className="col-span-1 h-4 bg-slate-100 rounded-md" />
                </div>
              ))}
            </div>
          </div>
        ) : isError && !data ? (
          <div className="bg-white rounded-2xl border border-red-200 p-10 text-center flex flex-col items-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-3">
              <AlertCircle size={22} />
            </div>
            <p className="text-sm font-bold text-slate-900 mb-1">تعذّر تحميل قائمة الأهداف</p>
            <p className="text-xs text-slate-500 mb-4">حدث تأخر مؤقت في الاتصال بالخادم. يمكنك إعادة المحاولة دون فقدان الفلاتر الحالية.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
            >
              <RotateCcw size={14} />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        ) : goals.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
              <Target size={26} />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">لا توجد أهداف مطابقة</h3>
            <p className="text-xs text-slate-500 max-w-md mb-5">
              يمكنك إضافة هدف جديد وربطه بأي خطة تشغيلية أو تغيير خيارات الفلترة الحالية.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingGoal(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
            >
              <Plus size={15} />
              <span>إضافة هدف</span>
            </button>
          </div>
        ) : viewMode === 'table' ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-emerald-800 text-white text-xs font-bold">
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-20 text-center">
                      رقم الهدف
                    </th>
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 min-w-[240px]">
                      الهدف
                    </th>
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-44">
                      مرجع الهدف
                    </th>
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-48">
                      الخطة التابع لها
                    </th>
                    {hasDepartments && (
                      <th className="py-3.5 px-4 border-l border-emerald-700/60 w-36">
                        القسم
                      </th>
                    )}
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-28 text-center">
                      عدد المهام
                    </th>
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-36 text-center">
                      نسبة الإنجاز
                    </th>
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-28 text-center">
                      الحالة
                    </th>
                    <th className="py-3.5 px-4 border-l border-emerald-700/60 w-32 text-center">
                      تاريخ الإنشاء
                    </th>
                    <th className="py-3.5 px-4 w-28 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {goals.map((g) => {
                    const stMeta = GOAL_STATUS_META[g.status] || GOAL_STATUS_META.not_started;
                    return (
                      <tr
                        key={g.id}
                        onClick={() => setSelectedGoal(g)}
                        className="hover:bg-emerald-50/40 cursor-pointer transition-colors group"
                      >
                        <td className="py-3.5 px-4 text-center font-bold text-slate-600">
                          {formatNumber(g.goalNumber)}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 leading-relaxed">
                          <div className="line-clamp-2" title={g.title}>
                            {g.title}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">{renderGoalSourceBadge(g)}</td>
                        <td
                          className="py-3.5 px-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            href={`/dashboard/plans/${g.planId}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                          >
                            <Briefcase size={13} className="shrink-0" />
                            <span className="truncate max-w-[160px]" title={g.planName}>
                              {g.planName}
                            </span>
                          </Link>
                        </td>
                        {hasDepartments && (
                          <td className="py-3.5 px-4 text-slate-600">
                            {g.departmentName || '—'}
                          </td>
                        )}
                        <td className="py-3.5 px-4 text-center font-bold text-slate-700">
                          <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {formatNumber(g.tasksCount)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col items-center gap-1">
                            <span className="font-bold text-slate-800">
                              {formatNumber(g.progress)}%
                            </span>
                            <div className="w-24 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full"
                                style={{ width: `${Math.min(100, Math.max(0, g.progress))}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.badgeClass}`}
                          >
                            {stMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center text-slate-500">
                          {formatDate(g.createdAt)}
                        </td>
                        <td
                          className="py-3.5 px-4 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <Link
                              href={`/dashboard/plans/${g.planId}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                              title="فتح الخطة"
                            >
                              <ExternalLink size={14} />
                            </Link>
                            {g.canEdit && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGoal(g);
                                  setModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                title="تعديل الهدف"
                              >
                                <Pencil size={14} />
                              </button>
                            )}
                            {g.canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeletingGoal(g)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                                title="حذف الهدف"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Cards View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {goals.map((g) => {
              const stMeta = GOAL_STATUS_META[g.status] || GOAL_STATUS_META.not_started;
              return (
                <div
                  key={g.id}
                  onClick={() => setSelectedGoal(g)}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-black">
                        #{formatNumber(g.goalNumber)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.badgeClass}`}
                        >
                          {stMeta.label}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 leading-relaxed line-clamp-2">
                      {g.title}
                    </h3>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {renderGoalSourceBadge(g)}
                      <div
                        className="text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={`/dashboard/plans/${g.planId}`}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                        >
                          <Briefcase size={12} />
                          <span className="truncate max-w-[140px]">{g.planName}</span>
                        </Link>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-500">
                          المهام: {formatNumber(g.tasksDone)} / {formatNumber(g.tasksCount)}
                        </span>
                        <span className="font-bold text-emerald-700">
                          {formatNumber(g.progress)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, g.progress))}%` }}
                        />
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between text-[11px] text-slate-400"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span>{formatDate(g.createdAt)}</span>
                      <div className="flex items-center gap-1">
                        <Link
                          href={`/dashboard/plans/${g.planId}`}
                          className="px-2.5 py-1 rounded-lg font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors"
                        >
                          فتح الخطة
                        </Link>
                        {g.canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingGoal(g);
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="تعديل"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                        {g.canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletingGoal(g)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50"
                            title="حذف"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ترقيم صفحات الأهداف */}
        {totalPages > 1 && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-xs text-xs transition-opacity ${
              isPlaceholderData ? 'opacity-60' : 'opacity-100'
            }`}
          >
            <span className="text-slate-500 font-medium">
              عرض {formatNumber((page - 1) * GOALS_PAGE_SIZE + 1)}–
              {formatNumber(Math.min(page * GOALS_PAGE_SIZE, totalGoals))} من أصل{' '}
              {formatNumber(totalGoals)} هدف
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || isFetching}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                <ChevronRight size={14} />
                <span>السابق</span>
              </button>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                {formatNumber(page)} / {formatNumber(totalPages)}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || isFetching}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                <span>التالي</span>
                <ChevronLeft size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Goal Modal (Shared GoalFormModal) */}
      <GoalFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingGoal(null);
        }}
        plans={plans}
        departments={departments as Array<{ id: string; name: string }>}
        initialGoal={editingGoal}
        onSave={handleSaveGoal}
      />

      {/* Goal Details Modal */}
      <GoalDetailsModal
        goal={
          selectedGoal
            ? goals.find((g) => g.id === selectedGoal.id) ?? selectedGoal
            : null
        }
        onClose={() => setSelectedGoal(null)}
        onEdit={(g) => {
          setEditingGoal(g);
          setModalOpen(true);
        }}
        onDelete={(g) => setDeletingGoal(g)}
        onAddTask={(g) => setTaskTargetGoal(g)}
      />

      {/* Unified Add Task Modal for Selected Goal */}
      {taskTargetGoal && (
        <TaskFormModal
          open={Boolean(taskTargetGoal)}
          onClose={() => setTaskTargetGoal(null)}
          mode="add"
          goalId={taskTargetGoal.id}
          goalIndex={taskTargetGoal.goalNumber}
          goalText={taskTargetGoal.title}
          taskIndex={taskTargetGoal.tasksCount + 1}
          currentWeightSum={taskTargetGoal.tasks.reduce((sum, t) => sum + (t.weight ?? 0), 0)}
          members={membersList}
          allowMultiAssign={true}
          allowInviteByEmail={true}
          onSave={async (payload: TaskFormData | TaskFormData[], addAnother: boolean) => {
            const items = Array.isArray(payload) ? payload : [payload];
            const first = items[0];
            const assignees =
              first.assignees && first.assignees.length > 0
                ? first.assignees
                : [
                    {
                      memberId: first.assigneeMemberId ?? null,
                      name: first.assignee,
                      email: first.assigneeEmail ?? null,
                      invite: first.assigneeInvite,
                    },
                  ];
            try {
              const res = await createTaskMut.mutateAsync({
                goalId: taskTargetGoal.id,
                title: first.title,
                titles: items.map((i) => i.title),
                assignees,
                followerMemberId: first.followerMemberId ?? null,
                followerName: first.follower || null,
                dueDate: first.dueDate,
                importance: first.priority,
                status: 'not_started',
                progress: 0,
                weight: first.weight ?? null,
                cost: first.cost ?? null,
                currency: first.currency ?? null,
              });
              toast.success(res?.message || 'تم إضافة المهمة للهدف بنجاح');
              if (!addAnother) {
                setTaskTargetGoal(null);
              }
            } catch (err: any) {
              toast.error(err?.response?.data?.message || 'تعذّر إضافة المهمة');
              throw err;
            }
          }}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingGoal)}
        onCancel={() => setDeletingGoal(null)}
        onConfirm={handleConfirmDelete}
        title="تأكيد حذف الهدف"
        message={
          deletingGoal && deletingGoal.tasksCount > 0
            ? `تنبيه: هذا الهدف يحتوي على (${formatNumber(deletingGoal.tasksCount)}) مهام مرتبطة به. حذف الهدف سيؤدي إلى حذف مهامه المرتبطة أيضاً. هل أنت متأكد من المتابعة؟`
            : 'هل أنت متأكد من رغبتك في حذف هذا الهدف؟ لا يمكن التراجع عن هذا الإجراء.'
        }
        confirmLabel="حذف الهدف"
        variant="danger"
      />
    </DashboardLayout>
  );
}
