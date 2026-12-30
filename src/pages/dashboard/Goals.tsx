import React, { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { appendReturnTo } from '@/utils/planReturnContext';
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
import {
  GROUP_BG,
  GROUP_ACCENTS,
  UNIFIED_TABLE_CLASSES,
  UNIFIED_STATUS_STYLES,
  UNIFIED_PILL_BASE,
  ManagementPageHeader,
  ManagementQuickTabs,
  UnifiedProgressBar,
  ManagementTableSkeleton,
  ManagementErrorState,
  ManagementEmptyState,
  ManagementPagination,
} from '@/components/dashboard/ManagementPagePrimitives';
import { formatDate, formatNumber } from '@/utils/formatters';
import { toast } from 'react-hot-toast';
import {
  Target,
  Plus,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  ExternalLink,
  X,
  ListChecks,
  User,
  Calendar,
} from 'lucide-react';

// ——————————————————————————————————————————————
// Badge & Formatting Helpers
// ——————————————————————————————————————————————

const SOURCE_BADGES: Record<string, { label: string; className: string }> = {
  management: {
    label: 'الإدارة',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  kpi: {
    label: 'KPI',
    className: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  custom: {
    label: 'مخصص',
    className: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  swot: {
    label: 'تحليل SWOT',
    className: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  pest: {
    label: 'تحليل PEST',
    className: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  pestel: {
    label: 'تحليل PEST',
    className: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  porter: {
    label: 'تحليل قوى بورتر',
    className: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  'feasibility-study': {
    label: 'دراسة الجدوى',
    className: 'bg-sky-100 text-sky-800 border-sky-200',
  },
};

export function renderGoalSourceBadge(
  goal: {
    source: string;
    sourceType: string;
    referenceDetail?: string | null;
    sourceRun?: { id: string; title: string; toolSlug: string } | null;
  },
  allowOpenTool: boolean = true,
  returnTo?: string | null
) {
  const key = (goal.sourceType === 'custom' ? 'custom' : goal.source || 'swot').toLowerCase();
  const meta = SOURCE_BADGES[key] || {
    label: key.toUpperCase(),
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  };

  const baseHref =
    allowOpenTool && goal.sourceRun && goal.sourceType === 'tool'
      ? goal.sourceRun.toolSlug === 'swot'
        ? `/tools/swot/${goal.sourceRun.id}/strategies`
        : `/tools/${goal.sourceRun.toolSlug}?runId=${goal.sourceRun.id}`
      : null;
  const runHref = baseHref ? appendReturnTo(baseHref, returnTo) : null;

  return (
    <div className="flex flex-col items-center gap-1 max-w-[160px] mx-auto">
      {runHref ? (
        <Link
          href={runHref}
          onClick={(e) => e.stopPropagation()}
          className={`${UNIFIED_PILL_BASE} gap-1 ${meta.className} hover:opacity-85 transition-opacity`}
          title="فتح التحليل الأصلي"
        >
          <span>{meta.label}</span>
          <ExternalLink size={10} />
        </Link>
      ) : (
        <span className={`${UNIFIED_PILL_BASE} ${meta.className}`}>
          {meta.label}
        </span>
      )}
      {goal.referenceDetail ? (
        <span
          className="text-[11px] text-gray-500 truncate max-w-full"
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
    badgeClass: UNIFIED_STATUS_STYLES.completed,
    dotColor: '#10B981',
  },
  in_progress: {
    label: 'قيد التنفيذ',
    badgeClass: UNIFIED_STATUS_STYLES.in_progress,
    dotColor: '#1A4BE6',
  },
  not_started: {
    label: 'لم يبدأ',
    badgeClass: UNIFIED_STATUS_STYLES.not_started,
    dotColor: '#8792A8',
  },
};

const TASK_STATUS_BADGE: Record<string, { label: string; className: string }> = {
  completed: { label: 'أُنجزت', className: UNIFIED_STATUS_STYLES.completed },
  in_progress: { label: 'قيد الإنجاز', className: UNIFIED_STATUS_STYLES.in_progress },
  overdue: { label: 'متأخرة', className: UNIFIED_STATUS_STYLES.overdue },
  not_started: { label: 'لم تبدأ', className: UNIFIED_STATUS_STYLES.not_started },
};

// ——————————————————————————————————————————————
// Goal Details Modal (Shows Goal tasks, progress & "فتح الخطة")
// ——————————————————————————————————————————————

interface GoalDetailDrawerProps {
  goal: UnifiedGoalItem | null;
  allowOpenTool: boolean;
  onClose: () => void;
  onEdit: (goal: UnifiedGoalItem) => void;
  onDelete: (goal: UnifiedGoalItem) => void;
  onAddTask: (goal: UnifiedGoalItem) => void;
}

const GoalDetailsModal: React.FC<GoalDetailDrawerProps> = ({
  goal,
  allowOpenTool,
  onClose,
  onEdit,
  onDelete,
  onAddTask,
}) => {
  if (!goal) return null;

  const statusMeta = GOAL_STATUS_META[goal.status] || GOAL_STATUS_META.not_started;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[2px] overflow-y-auto"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden flex flex-col max-h-[90dvh] animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center justify-center font-black text-sm shrink-0">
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
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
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
              {renderGoalSourceBadge(goal, allowOpenTool)}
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
            <div>
              <span className="text-[11px] text-slate-400 block mb-1">القسم</span>
              {goal.departmentId && goal.departmentName ? (
                <Link
                  href={`/dashboard/departments/${goal.departmentId}`}
                  className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 hover:underline inline-flex items-center gap-1"
                >
                  <Building2 size={13} className="text-indigo-500" />
                  <span>{goal.departmentName}</span>
                </Link>
              ) : (
                <span className="text-xs font-medium text-slate-400 inline-flex items-center gap-1">
                  <Building2 size={13} className="text-slate-300" />
                  <span>بدون قسم محدد</span>
                </span>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700">نسبة إنجاز الهدف</span>
              <span className="text-sm font-black text-indigo-700 tabular-nums">
                {formatNumber(goal.progress)}%
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-600 rounded-full transition-all duration-300"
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
                <ListChecks size={16} className="text-indigo-600" />
                <span>مهام الهدف ({formatNumber(goal.tasks.length)})</span>
              </h4>
              {goal.canEdit && (
                <button
                  type="button"
                  onClick={() => onAddTask(goal)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                >
                  <Plus size={13} />
                  <span>إضافة مهمة لهذا الهدف</span>
                </button>
              )}
            </div>

            {goal.tasks.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <p className="text-xs text-slate-500 mb-2">لا توجد مهام مسجلة تحت هذا الهدف حتى الآن.</p>
                {goal.canEdit && (
                  <button
                    type="button"
                    onClick={() => onAddTask(goal)}
                    className="text-xs font-bold text-indigo-600 hover:underline"
                  >
                    + أضف أول مهمة الآن
                  </button>
                )}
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
                            className="h-full bg-indigo-600 rounded-full"
                            style={{ width: `${t.progress}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-slate-700 w-9 text-left tabular-nums">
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
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors"
              >
                <Trash2 size={13} />
                <span>حذف</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/dashboard/plans/${goal.planId}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-xs"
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
  const isAdmin = workspace?.role === 'owner' || workspace?.role === 'admin';
  const { data: departments = [] } = useDepartments();
  const { data: orgMembers } = useOrgMembers(isSessionReady && isAdmin);

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // افتراضياً عرض البطاقات على الشاشات الصغيرة (< 768px) لتجربة جوال مريحة
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setViewMode('cards');
    }
  }, []);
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
    if (router.query.action === 'new' && isAdmin) setModalOpen(true);
  }, [router.isReady, router.query, isAdmin]);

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
        options: [
          ...departments.map((d: any) => ({ value: d.id, label: d.name })),
          { value: '__none__', label: 'بدون قسم محدد' },
        ],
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
        { value: 'in_progress', label: 'قيد التنفيذ', dotColor: '#1A4BE6' },
        { value: 'not_started', label: 'لم يبدأ', dotColor: '#8792A8' },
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

  const syncDeptQueryParam = (nextDeptId: string) => {
    const nextQuery: Record<string, any> = { ...router.query };
    if (nextDeptId) {
      nextQuery.departmentId = nextDeptId;
    } else {
      delete nextQuery.departmentId;
    }
    router.replace({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
  };

  const handleFilterChange = (key: string, val: any) => {
    setPage(1);
    if (key === 'source') setSourceFilter(val || '');
    else if (key === 'planId') setPlanFilter(val || '');
    else if (key === 'departmentId') {
      const nextDept = val || '';
      setDeptFilter(nextDept);
      syncDeptQueryParam(nextDept);
    } else if (key === 'status') setStatusFilter(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleQuickDeptSelect = (nextDeptId: string) => {
    setPage(1);
    setDeptFilter(nextDeptId);
    syncDeptQueryParam(nextDeptId);
  };

  const handleInlineDepartmentChange = async (goal: UnifiedGoalItem, nextDeptId: string) => {
    const normalizedNext = nextDeptId || null;
    if (normalizedNext === (goal.departmentId || null)) return;
    try {
      await updateGoalMut.mutateAsync({
        id: goal.id,
        payload: { departmentId: normalizedNext },
      });
      const deptName = normalizedNext
        ? (departments as Array<{ id: string; name: string }>).find((d) => d.id === normalizedNext)?.name
        : null;
      toast.success(deptName ? `تم ربط الهدف بقسم "${deptName}"` : 'تم إزالة ربط الهدف بالقسم');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'تعذّر تحديث قسم الهدف');
    }
  };

  const handleClearAll = () => {
    setPage(1);
    setSearch('');
    setDebouncedSearch('');
    setSourceFilter('');
    setPlanFilter('');
    setDeptFilter('');
    syncDeptQueryParam('');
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
        <title>إدارة الأهداف | Enterplan</title>
      </Head>

      <div className="space-y-6" dir="rtl">
        {/* Top Action Bar (موحّد مع صفحة إدارة المهام) */}
        <ManagementPageHeader
          icon={Target}
          title="إدارة الأهداف"
          count={data?.allCount ?? data?.total ?? 0}
          countLabel="هدف"
          subtitle={`متوسط الإنجاز العام: ${formatNumber(data?.summary?.avgProgress ?? 0)}% • مكتملة: ${formatNumber(data?.summary?.completedGoals ?? 0)} • قيد التنفيذ: ${formatNumber(data?.summary?.inProgressGoals ?? 0)}`}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onExportExcel={handleExportExcel}
          exportDisabled={goals.length === 0}
          exporting={exporting}
          addLabel={isAdmin ? 'إضافة هدف' : undefined}
          onAdd={
            isAdmin
              ? () => {
                  setEditingGoal(null);
                  setModalOpen(true);
                }
              : undefined
          }
        />

        {/* Quick Tabs + FilterBar (مدمج بسطر واحد للفلاتر دون فراغات زائدة) */}
        <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-sm p-3 sm:p-3.5 rounded-2xl border border-slate-200/80 shadow-sm">
          <FilterBar
            compact={true}
            leadingSlot={
              <ManagementQuickTabs
                ariaLabel="تبويبات الأهداف السريعة"
                activeKey={
                  statusFilter === 'in_progress' || statusFilter === 'completed'
                    ? statusFilter
                    : 'all'
                }
                onChange={(nextKey) => {
                  setPage(1);
                  setStatusFilter(nextKey === 'all' ? '' : nextKey);
                }}
                tabs={[
                  {
                    key: 'all',
                    label: 'كل الأهداف',
                    count: data?.allCount ?? data?.summary?.totalGoals ?? totalGoals,
                    icon: Target,
                  },
                  {
                    key: 'in_progress',
                    label: 'قيد التنفيذ',
                    count: data?.summary?.inProgressGoals ?? 0,
                    icon: Clock,
                  },
                  {
                    key: 'completed',
                    label: 'المكتملة',
                    count: data?.summary?.completedGoals ?? 0,
                    icon: CheckCircle2,
                  },
                ]}
              />
            }
            filters={filterConfigs}
            values={filterValues}
            onChange={handleFilterChange}
            onClearAll={handleClearAll}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="ابحث في الهدف، المرجع، أو الخطة..."
            totalResults={totalGoals}
            resultsLabel="هدف"
            isLoading={isFetching}
            className="mb-0!"
          />
        </div>

        {/* Content: Skeleton / Error / Empty / Table or Cards */}
        {!isSessionReady || (isLoading && !data) ? (
          <ManagementTableSkeleton label="جاري تحميل الأهداف" />
        ) : isError && !data ? (
          <ManagementErrorState
            title="تعذّر تحميل قائمة الأهداف"
            onRetry={() => refetch()}
          />
        ) : goals.length === 0 ? (
          <ManagementEmptyState
            icon={Target}
            title="لا توجد أهداف مطابقة"
            description={
              isAdmin
                ? 'يمكنك إضافة هدف جديد وربطه بأي خطة تشغيلية أو تغيير خيارات الفلترة الحالية.'
                : 'لا توجد أهداف مرتبطة بمهامك حالياً ضمن الفلاتر المحددة.'
            }
            actionLabel={isAdmin ? 'إضافة هدف' : undefined}
            onAction={
              isAdmin
                ? () => {
                    setEditingGoal(null);
                    setModalOpen(true);
                  }
                : undefined
            }
          />
        ) : viewMode === 'table' ? (
          <div className={UNIFIED_TABLE_CLASSES.shell}>
            <table className="w-full min-w-[1080px] border-collapse">
              <thead>
                <tr className={UNIFIED_TABLE_CLASSES.theadRow}>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} w-20`}>
                    رقم الهدف
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[230px]`}>
                    الهدف
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[130px]`}>
                    مرجع الهدف
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[150px]`}>
                    الخطة التابع لها
                  </th>
                  {hasDepartments && (
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[115px]`}>
                      الإدارة / القسم
                    </th>
                  )}
                  <th className={`${UNIFIED_TABLE_CLASSES.th} w-24`}>
                    عدد المهام
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} w-28`}>
                    نسبة الإنجاز
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} w-28`}>
                    الحالة
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} w-28`}>
                    تاريخ الإنشاء
                  </th>
                  <th className={`${UNIFIED_TABLE_CLASSES.th} w-28`}>
                    إجراءات
                  </th>
                </tr>
              </thead>
              <tbody className={UNIFIED_TABLE_CLASSES.tbody}>
                {goals.map((g, idx) => {
                  const stMeta = GOAL_STATUS_META[g.status] || GOAL_STATUS_META.not_started;
                  const bg = GROUP_BG[idx % GROUP_BG.length];
                  const accentColor = GROUP_ACCENTS[idx % GROUP_ACCENTS.length];
                  return (
                    <tr
                      key={g.id}
                      onClick={() => setSelectedGoal(g)}
                      style={{ backgroundColor: bg }}
                      className={`border-t border-t-gray-300 ${UNIFIED_TABLE_CLASSES.tr} cursor-pointer group`}
                    >
                      <td
                        style={{ backgroundColor: bg, borderInlineStart: `4px solid ${accentColor}` }}
                        className={`${UNIFIED_TABLE_CLASSES.td} font-bold text-gray-700 tabular-nums`}
                      >
                        {formatNumber(g.goalNumber)}
                      </td>
                      <td className={`${UNIFIED_TABLE_CLASSES.td} text-right font-semibold text-gray-900 leading-relaxed`}>
                        <div className="line-clamp-2" title={g.title}>
                          {g.title}
                        </div>
                      </td>
                      <td className={UNIFIED_TABLE_CLASSES.td}>{renderGoalSourceBadge(g, isAdmin, router.asPath)}</td>
                      <td
                        className={`${UNIFIED_TABLE_CLASSES.td} font-semibold`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Link
                          href={`/dashboard/plans/${g.planId}`}
                          className="text-emerald-800 hover:underline inline-flex items-center gap-1"
                        >
                          <span className="truncate max-w-[150px]" title={g.planName}>
                            {g.planName}
                          </span>
                        </Link>
                      </td>
                      {hasDepartments && (
                        <td
                          className={`${UNIFIED_TABLE_CLASSES.td} font-semibold text-gray-800`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {g.canEdit && departments.length > 0 ? (
                            <select
                              aria-label={`قسم الهدف ${g.goalNumber}`}
                              value={g.departmentId || ''}
                              disabled={updateGoalMut.isPending}
                              onChange={(e) => handleInlineDepartmentChange(g, e.target.value)}
                              className="w-full max-w-[155px] h-8 px-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white/90 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 cursor-pointer disabled:opacity-60"
                            >
                              <option value="">بدون قسم</option>
                              {(departments as Array<{ id: string; name: string }>).map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          ) : g.departmentId && g.departmentName ? (
                            <Link
                              href={`/dashboard/departments/${g.departmentId}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 border border-slate-200 text-xs font-semibold text-slate-700 hover:text-indigo-700 hover:border-indigo-200 transition-colors"
                            >
                              <Building2 size={11} className="text-slate-400" />
                              <span className="truncate max-w-[120px]">{g.departmentName}</span>
                            </Link>
                          ) : (
                            <span className="text-xs text-slate-400 font-normal">بدون قسم</span>
                          )}
                        </td>
                      )}
                      <td className={`${UNIFIED_TABLE_CLASSES.td} font-bold text-gray-800 tabular-nums`}>
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-white/75 border border-gray-200/80 text-gray-800">
                          {formatNumber(g.tasksCount)}
                        </span>
                      </td>
                      <td className={UNIFIED_TABLE_CLASSES.td}>
                        <UnifiedProgressBar value={g.progress} />
                      </td>
                      <td className={UNIFIED_TABLE_CLASSES.td}>
                        <span className={`${UNIFIED_PILL_BASE} ${stMeta.badgeClass}`}>
                          {stMeta.label}
                        </span>
                      </td>
                      <td className={`${UNIFIED_TABLE_CLASSES.td} text-gray-600 tabular-nums`}>
                        {formatDate(g.createdAt)}
                      </td>
                      <td
                        className={UNIFIED_TABLE_CLASSES.td}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`/dashboard/plans/${g.planId}`}
                            className="p-1.5 rounded-md bg-white/75 border border-gray-200/80 text-gray-600 hover:text-emerald-700 hover:bg-white transition-colors"
                            title="فتح الخطة"
                          >
                            <ExternalLink size={13} />
                          </Link>
                          {g.canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGoal(g);
                                setModalOpen(true);
                              }}
                              className="p-1.5 rounded-md bg-white/75 border border-gray-200/80 text-gray-600 hover:text-emerald-700 hover:bg-white transition-colors"
                              title="تعديل الهدف"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {g.canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeletingGoal(g)}
                              className="p-1.5 rounded-md bg-white/75 border border-gray-200/80 text-gray-600 hover:text-rose-600 hover:bg-white transition-colors"
                              title="حذف الهدف"
                            >
                              <Trash2 size={13} />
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
        ) : (
          /* Cards View */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {goals.map((g) => {
              const stMeta = GOAL_STATUS_META[g.status] || GOAL_STATUS_META.not_started;
              return (
                <div
                  key={g.id}
                  onClick={() => setSelectedGoal(g)}
                  className={`${UNIFIED_TABLE_CLASSES.card} cursor-pointer`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-black tabular-nums">
                        #{formatNumber(g.goalNumber)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`${UNIFIED_PILL_BASE} ${stMeta.badgeClass}`}>
                          {stMeta.label}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 leading-relaxed line-clamp-2">
                      {g.title}
                    </h3>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {renderGoalSourceBadge(g, isAdmin, router.asPath)}
                      <div
                        className="flex flex-wrap items-center gap-2 text-xs"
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

                    {hasDepartments && (
                      <div
                        className="flex items-center gap-1.5 text-[11px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Building2 size={12} className={g.departmentName ? 'text-slate-500' : 'text-slate-300'} />
                        {g.departmentId && g.departmentName ? (
                          <button
                            type="button"
                            onClick={() => handleQuickDeptSelect(g.departmentId!)}
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-semibold border border-slate-200 transition-colors"
                            title="تصفية أهداف هذا القسم"
                          >
                            {g.departmentName}
                          </button>
                        ) : (
                          <span className="text-slate-400">بدون قسم محدد</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-slate-500">
                          المهام: {formatNumber(g.tasksDone)} / {formatNumber(g.tasksCount)}
                        </span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {formatNumber(g.progress)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, g.progress))}%` }}
                        />
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between text-[11px] text-slate-400"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="tabular-nums">{formatDate(g.createdAt)}</span>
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
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                            title="تعديل"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                        {g.canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletingGoal(g)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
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
        <ManagementPagination
          page={page}
          totalPages={totalPages}
          pageSize={GOALS_PAGE_SIZE}
          totalItems={totalGoals}
          itemLabel="هدف"
          isFetching={isFetching}
          isPlaceholderData={isPlaceholderData}
          onPageChange={setPage}
        />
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
        allowOpenTool={isAdmin}
        onClose={() => setSelectedGoal(null)}
        onEdit={(g) => {
          setEditingGoal(g);
          setModalOpen(true);
        }}
        onDelete={(g) => setDeletingGoal(g)}
        onAddTask={(g) => {
          if (!isAdmin || !g.canEdit) return;
          setTaskTargetGoal(g);
        }}
      />

      {/* Unified Add Task Modal for Selected Goal */}
      {isAdmin && taskTargetGoal && (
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
