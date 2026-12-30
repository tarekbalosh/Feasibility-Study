import React, { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useDepartments } from '@/hooks/useDepartments';
import { useOrgMembers } from '@/hooks/useOrg';
import {
  useWorkspaceTasks,
  useWorkspaceTaskCounts,
  useWorkspaceTaskMeta,
  prefetchWorkspaceTasks,
  useCreateWorkspaceTask,
  useUpdateWorkspaceTask,
  useDeleteWorkspaceTask,
  exportTasksExcel,
  type UnifiedTaskItem,
} from '@/services/goalsTasks.service';
import {
  FilterBar,
  type FilterItemConfig,
  type FilterValues,
  type DateRangeValue,
  useSourceFilterConfig,
} from '@/components/ui/filters';
import { TaskFormModal, type TaskFormData } from '@/components/tasks/TaskFormModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { renderGoalSourceBadge } from '@/pages/dashboard/Goals';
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
  ListChecks,
  User,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  Building2,
  Target,
  Pencil,
  Trash2,
  Clock,
} from 'lucide-react';

// ——————————————————————————————————————————————
// Constants & Badges
// ——————————————————————————————————————————————

const IMPORTANCE_META: Record<
  'high' | 'medium' | 'normal',
  { label: string; className: string; dotColor: string }
> = {
  high: {
    label: 'عالية',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    dotColor: '#E11D48',
  },
  medium: {
    label: 'متوسطة',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
    dotColor: '#F59E0B',
  },
  normal: {
    label: 'عادية',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: '#10B981',
  },
};

const STATUS_META: Record<
  'completed' | 'in_progress' | 'not_started' | 'overdue',
  { label: string; className: string }
> = {
  completed: {
    label: 'أُنجزت',
    className: UNIFIED_STATUS_STYLES.completed,
  },
  in_progress: {
    label: 'قيد الإنجاز',
    className: UNIFIED_STATUS_STYLES.in_progress,
  },
  not_started: {
    label: 'لم تبدأ',
    className: UNIFIED_STATUS_STYLES.not_started,
  },
  overdue: {
    label: 'متأخرة',
    className: UNIFIED_STATUS_STYLES.overdue,
  },
};

// ——————————————————————————————————————————————
// Main Page: /dashboard/Tasks
// ——————————————————————————————————————————————

const PAGE_SIZE = 30;

export default function TasksPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { workspace, isLoading: wsLoading } = useWorkspace();
  const isSessionReady = isAuthenticated && !authLoading && !wsLoading && Boolean(workspace?.id);
  const isAdmin = workspace?.role === 'owner' || workspace?.role === 'admin';

  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // افتراضياً عرض البطاقات على الشاشات الصغيرة (< 768px) لتجربة جوال مريحة
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setViewMode('cards');
    }
  }, []);
  const [activeTab, setActiveTab] = useState<'all' | 'mine' | 'overdue'>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [importanceFilter, setImportanceFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [goalFilter, setGoalFilter] = useState('');
  const [linkTypeFilter, setLinkTypeFilter] = useState<'' | 'goal' | 'standalone'>('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeValue>({});
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [metaRequested, setMetaRequested] = useState(false);
  const [editingTask, setEditingTask] = useState<UnifiedTaskItem | null>(null);
  const [defaultGoalIdForNew, setDefaultGoalIdForNew] = useState<string | undefined>(undefined);
  const [deletingTask, setDeletingTask] = useState<UnifiedTaskItem | null>(null);
  // حالة مؤقتة أثناء سحب شريط نسبة الإنجاز لتحديث الرقم فوراً قبل التثبيت
  const [draftProgress, setDraftProgress] = useState<Record<string, number>>({});

  // Debounce search 300ms لمنع إرسال طلب مع كل حرف
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.tab === 'mine') {
      setActiveTab(isAdmin ? 'mine' : 'all');
    } else if (router.query.tab === 'overdue') {
      setActiveTab('overdue');
    }
    if (typeof router.query.goalId === 'string') {
      setGoalFilter(router.query.goalId);
      setDefaultGoalIdForNew(router.query.goalId);
      setMetaRequested(true);
    }
    if (typeof router.query.planId === 'string') {
      setPlanFilter(router.query.planId);
      setMetaRequested(true);
    }
    if (typeof router.query.departmentId === 'string') setDeptFilter(router.query.departmentId);
    if (typeof router.query.source === 'string') setSourceFilter(router.query.source);
    if (router.query.action === 'new' && isAdmin) {
      setMetaRequested(true);
      setModalOpen(true);
    }
  }, [router.isReady, router.query, isAdmin]);

  const queryParams = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      tab: activeTab,
      assignee: assigneeFilter || undefined,
      status: statusFilter || undefined,
      importance: importanceFilter || undefined,
      planId: planFilter || undefined,
      departmentId: deptFilter || undefined,
      goalId: goalFilter || undefined,
      linkType: linkTypeFilter || undefined,
      source: sourceFilter || undefined,
      start: dateRange.from || undefined,
      end: dateRange.to || undefined,
      page,
      limit: PAGE_SIZE,
    }),
    [
      debouncedSearch,
      activeTab,
      assigneeFilter,
      statusFilter,
      importanceFilter,
      planFilter,
      deptFilter,
      goalFilter,
      linkTypeFilter,
      sourceFilter,
      dateRange.from,
      dateRange.to,
      page,
    ]
  );

  // تحميل مستقل للأعداد، وقائمة المهام المرقّمة، وتحميل كسول للخطط والأهداف عند فتح الفلاتر أو النافذة
  const { data: countsData } = useWorkspaceTaskCounts(isSessionReady);
  const {
    data,
    isLoading,
    isFetching,
    isPlaceholderData,
    isError,
    refetch,
  } = useWorkspaceTasks(queryParams, isSessionReady);

  const shouldLoadMeta =
    isSessionReady && (modalOpen || metaRequested || Boolean(planFilter) || Boolean(goalFilter));
  const { data: metaData } = useWorkspaceTaskMeta(shouldLoadMeta);
  const { data: departments = [] } = useDepartments();
  const { data: orgMembers } = useOrgMembers(isSessionReady && isAdmin);

  const createTaskMut = useCreateWorkspaceTask();
  const updateTaskMut = useUpdateWorkspaceTask();
  const deleteTaskMut = useDeleteWorkspaceTask();

  const tasks = data?.tasks ?? [];
  const totalTasks = data?.total ?? tasks.length;
  const totalPages = Math.max(1, Math.ceil(totalTasks / PAGE_SIZE));
  const plans = metaData?.plans ?? data?.plans ?? [];
  const goals = metaData?.goals ?? data?.goals ?? [];
  const counts = countsData ?? data?.counts ?? {
    all: 0,
    mine: 0,
    overdue: 0,
    completed: 0,
    inProgress: 0,
    notStarted: 0,
  };

  const prefetchTab = (tab: 'all' | 'mine' | 'overdue') => {
    if (!isSessionReady || tab === activeTab) return;
    prefetchWorkspaceTasks(queryClient, {
      ...queryParams,
      tab,
      assignee: tab === 'mine' ? undefined : queryParams.assignee,
      page: 1,
    });
  };

  const membersList = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email?: string }>();
    (Array.isArray(orgMembers) ? orgMembers : []).forEach((m: any) => {
      const name = m.name || m.user?.name || m.email;
      if (m.id && name) {
        map.set(m.id, { id: m.id, name, email: m.email || m.user?.email });
      }
    });
    return Array.from(map.values());
  }, [orgMembers]);

  const assigneeFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    if (isAdmin) {
      membersList.forEach((m) => map.set(m.id, m.name));
    }
    tasks.forEach((t) => {
      if (t.assigneeMemberId && t.assigneeName) map.set(t.assigneeMemberId, t.assigneeName);
      else if (t.assigneeName) map.set(t.assigneeName, t.assigneeName);
    });
    return Array.from(map.entries()).map(([value, label]) => ({
      value,
      label,
      initials: label.trim().slice(0, 2),
    }));
  }, [isAdmin, membersList, tasks]);

  const departmentFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    if (isAdmin) {
      (Array.isArray(departments) ? departments : []).forEach((d: any) => {
        if (d?.id && d?.name) map.set(d.id, d.name);
      });
    }
    plans.forEach((p) => {
      if (p.departmentId && p.departmentName && !map.has(p.departmentId)) {
        map.set(p.departmentId, p.departmentName);
      }
    });
    tasks.forEach((t) => {
      if (t.departmentId && t.departmentName && !map.has(t.departmentId)) {
        map.set(t.departmentId, t.departmentName);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [isAdmin, departments, plans, tasks]);

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

  const filterConfigs: FilterItemConfig[] = useMemo(
    () => [
      ...(isAdmin || assigneeFilterOptions.length > 1
        ? [
            {
              key: 'assignee',
              label: 'المسؤول',
              type: 'select' as const,
              icon: User,
              isAllOptionLabel: 'كل المسؤولين',
              options: assigneeFilterOptions,
              searchThreshold: 5,
            },
          ]
        : []),
      {
        key: 'status',
        label: 'الحالة',
        type: 'select',
        icon: CheckCircle2,
        isAllOptionLabel: 'كل الحالات',
        options: [
          { value: 'completed', label: 'أُنجزت', dotColor: '#10B981' },
          { value: 'in_progress', label: 'قيد الإنجاز', dotColor: '#1A4BE6' },
          { value: 'not_started', label: 'لم تبدأ', dotColor: '#8792A8' },
          { value: 'overdue', label: 'متأخرة', dotColor: '#E11D48' },
        ],
      },
      {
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
      },
      {
        key: 'departmentId',
        label: 'القسم',
        type: 'select',
        icon: Building2,
        isAllOptionLabel: 'كل الأقسام',
        options: departmentFilterOptions,
        searchThreshold: 5,
      },
      {
        key: 'planId',
        label: 'الخطة',
        type: 'select',
        icon: Briefcase,
        isAllOptionLabel: 'جميع الخطط',
        options: plans.map((p) => ({ value: p.id, label: p.name })),
        searchThreshold: 5,
      },
      {
        key: 'goalId',
        label: 'الهدف',
        type: 'select',
        icon: Target,
        isAllOptionLabel: 'جميع الأهداف',
        options: goals
          .filter((g) => (!planFilter ? true : g.planId === planFilter))
          .map((g) => ({ value: g.id, label: `#${g.goalNumber} ${g.title}` })),
        searchThreshold: 5,
      },
      {
        key: 'linkType',
        label: 'نوع المهمة',
        type: 'select',
        icon: Target,
        isAllOptionLabel: 'كل المهام',
        options: [
          { value: 'goal', label: 'مرتبطة بهدف' },
          { value: 'standalone', label: 'مستقلة' },
        ],
      },
      sourceFilterConfig,
      {
        key: 'dateRange',
        label: 'نطاق التاريخ',
        type: 'date-range',
      },
    ],
    [isAdmin, assigneeFilterOptions, departmentFilterOptions, plans, goals, planFilter, sourceFilterConfig]
  );

  const filterValues: FilterValues = useMemo(
    () => ({
      assignee: assigneeFilter,
      status: statusFilter,
      importance: importanceFilter,
      departmentId: deptFilter,
      planId: planFilter,
      goalId: goalFilter,
      linkType: linkTypeFilter,
      source: sourceFilter,
      dateRange,
    }),
    [assigneeFilter, statusFilter, importanceFilter, deptFilter, planFilter, goalFilter, linkTypeFilter, sourceFilter, dateRange]
  );

  const handleFilterChange = (key: string, val: any) => {
    setPage(1);
    if (key === 'assignee') setAssigneeFilter(val || '');
    else if (key === 'status') setStatusFilter(val || '');
    else if (key === 'importance') setImportanceFilter(val || '');
    else if (key === 'departmentId') setDeptFilter(val || '');
    else if (key === 'planId') setPlanFilter(val || '');
    else if (key === 'goalId') setGoalFilter(val || '');
    else if (key === 'linkType') setLinkTypeFilter(val === 'goal' || val === 'standalone' ? val : '');
    else if (key === 'source') setSourceFilter(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleClearAll = () => {
    setPage(1);
    setSearch('');
    setDebouncedSearch('');
    setAssigneeFilter('');
    setStatusFilter('');
    setImportanceFilter('');
    setDeptFilter('');
    setPlanFilter('');
    setGoalFilter('');
    setLinkTypeFilter('');
    setSourceFilter('');
    setDateRange({});
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const blob = await exportTasksExcel(queryParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `إدارة-المهام-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('تم تصدير المهام إلى Excel بنجاح');
    } catch {
      toast.error('تعذّر تصدير ملف Excel');
    } finally {
      setExporting(false);
    }
  };

  const handleTaskFormSave = async (
    payload: TaskFormData | TaskFormData[],
    addAnother: boolean
  ) => {
    try {
      if (editingTask) {
        const item = Array.isArray(payload) ? payload[0] : payload;
        const firstAssignee = item.assignees?.[0];
        await updateTaskMut.mutateAsync({
          id: editingTask.id,
          payload: {
            linkType: item.linkType === 'standalone' ? 'standalone' : 'goal',
            ...(item.linkType === 'standalone'
              ? {}
              : { goalId: item.goalId || editingTask.goalId || undefined }),
            title: item.title,
            assigneeMemberId: firstAssignee?.memberId ?? item.assigneeMemberId ?? null,
            assigneeName: firstAssignee?.name ?? item.assignee ?? null,
            followerMemberId: item.followerMemberId ?? null,
            followerName: item.follower || null,
            dueDate: item.dueDate || null,
            importance: item.priority,
            status: item.status || editingTask.status,
            progress:
              item.status === 'completed'
                ? 100
                : item.progress !== undefined
                  ? item.progress
                  : editingTask.progress,
            weight: item.linkType === 'standalone' ? null : item.weight ?? null,
            cost: item.cost ?? null,
          },
        });
        toast.success('تم تحديث المهمة بنجاح');
        setModalOpen(false);
        setEditingTask(null);
        return;
      }

      const items = Array.isArray(payload) ? payload : [payload];
      const first = items[0];
      const createLinkType = first?.linkType === 'standalone' ? 'standalone' : 'goal';
      if (createLinkType === 'goal' && !first?.goalId) {
        toast.error('يجب اختيار الهدف التابع له المهمة.');
        throw new Error('Missing goalId');
      }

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

      const res = await createTaskMut.mutateAsync({
        linkType: createLinkType,
        ...(createLinkType === 'goal' ? { goalId: first.goalId } : {}),
        title: first.title,
        titles: items.map((i) => i.title),
        assignees,
        followerMemberId: first.followerMemberId ?? null,
        followerName: first.follower || null,
        dueDate: first.dueDate,
        importance: first.priority,
        status:
          first.status === 'completed'
            ? 'completed'
            : first.status === 'in_progress'
              ? 'in_progress'
              : 'not_started',
        progress: first.status === 'completed' ? 100 : first.progress ?? 0,
        weight: createLinkType === 'standalone' ? null : first.weight ?? null,
        cost: first.cost ?? null,
        currency: first.currency ?? null,
      });

      toast.success(res?.message || 'تم إضافة المهمة وإسنادها بنجاح');
      if (!addAnother) {
        setModalOpen(false);
        setEditingTask(null);
      }
    } catch (err: any) {
      if (err?.response?.data?.message) {
        toast.error(err.response.data.message);
      } else if (err?.message !== 'Missing goalId') {
        toast.error('تعذّر حفظ المهمة');
      }
      throw err;
    }
  };

  const handleInlineUpdate = async (taskId: string, patch: Record<string, any>) => {
    try {
      await updateTaskMut.mutateAsync({ id: taskId, payload: patch });
      toast.success('تم تحديث المهمة');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'تعذّر تحديث المهمة');
    }
  };

  const commitProgressChange = (task: UnifiedTaskItem, nextVal: number) => {
    setDraftProgress((prev) => {
      if (!(task.id in prev)) return prev;
      const copy = { ...prev };
      delete copy[task.id];
      return copy;
    });
    if (nextVal !== task.progress) {
      handleInlineUpdate(task.id, { progress: nextVal });
    }
  };

  const findMatchedMember = (t: UnifiedTaskItem) => {
    const cleanAssignee = t.assigneeName?.trim().toLowerCase() || '';
    return membersList.find((m) => {
      if (t.assigneeMemberId && m.id === t.assigneeMemberId) return true;
      if (!cleanAssignee) return false;
      const mName = m.name.trim().toLowerCase();
      const mEmail = m.email?.trim().toLowerCase() || '';
      const mLocal = mEmail.includes('@') ? mEmail.split('@')[0] : '';
      return mName === cleanAssignee || mEmail === cleanAssignee || (mLocal !== '' && mLocal === cleanAssignee);
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingTask) return;
    try {
      await deleteTaskMut.mutateAsync(deletingTask.id);
      toast.success('تم حذف المهمة بنجاح');
      setDeletingTask(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'تعذّر حذف المهمة');
    }
  };

  return (
    <DashboardLayout>
      <Head>
        <title>إدارة المهام | Enterplan</title>
      </Head>

      <div className="space-y-6" dir="rtl">
        {/* Top Action Bar (موحّد مع صفحة إدارة الأهداف) */}
        <ManagementPageHeader
          icon={ListChecks}
          title={isAdmin ? 'إدارة المهام' : 'مهامي'}
          count={isAdmin ? counts.all : counts.mine}
          countLabel="مهمة"
          subtitle={`المنجزة: ${formatNumber(counts.completed)} • قيد الإنجاز: ${formatNumber(counts.inProgress)} • المتأخرة: ${formatNumber(counts.overdue)}`}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onExportExcel={handleExportExcel}
          exportDisabled={tasks.length === 0}
          exporting={exporting}
          addLabel={isAdmin ? 'إضافة مهمة' : undefined}
          onAdd={
            isAdmin
              ? () => {
                  setEditingTask(null);
                  setModalOpen(true);
                }
              : undefined
          }
        />

        {/* Quick Tabs + FilterBar (مدمج بسطر واحد للفلاتر دون فراغات زائدة) */}
        <div
          onMouseEnter={() => { if (!metaRequested) setMetaRequested(true); }}
          onFocus={() => { if (!metaRequested) setMetaRequested(true); }}
          className="sticky top-16 z-30 bg-white/95 backdrop-blur-sm p-3 sm:p-3.5 rounded-2xl border border-slate-200/80 shadow-sm"
        >
          <FilterBar
            compact={true}
            leadingSlot={
              <ManagementQuickTabs
                ariaLabel="تبويبات المهام السريعة"
                activeKey={activeTab}
                onChange={(nextKey) => {
                  const tab = nextKey as 'all' | 'mine' | 'overdue';
                  setActiveTab(tab);
                  if (tab === 'mine') setAssigneeFilter('');
                  setPage(1);
                }}
                tabs={
                  isAdmin
                    ? [
                        {
                          key: 'all',
                          label: 'كل المهام',
                          count: counts.all,
                          icon: ListChecks,
                          onPrefetch: () => prefetchTab('all'),
                        },
                        {
                          key: 'mine',
                          label: 'مهامي',
                          count: counts.mine,
                          icon: User,
                          onPrefetch: () => prefetchTab('mine'),
                        },
                        {
                          key: 'overdue',
                          label: 'المتأخرة',
                          count: counts.overdue,
                          icon: Clock,
                          onPrefetch: () => prefetchTab('overdue'),
                        },
                      ]
                    : [
                        {
                          key: 'all',
                          label: 'مهامي',
                          count: counts.mine,
                          icon: User,
                          onPrefetch: () => prefetchTab('all'),
                        },
                        {
                          key: 'overdue',
                          label: 'المتأخرة',
                          count: counts.overdue,
                          icon: Clock,
                          onPrefetch: () => prefetchTab('overdue'),
                        },
                      ]
                }
              />
            }
            filters={filterConfigs}
            values={filterValues}
            onChange={handleFilterChange}
            onClearAll={handleClearAll}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="ابحث في المهمة، الهدف، القسم..."
            totalResults={totalTasks}
            resultsLabel="مهمة"
            isLoading={isFetching}
            className="mb-0!"
          />
        </div>

        {/* Content: Skeleton / Error / Empty / Table or Cards */}
        {!isSessionReady || (isLoading && !data) ? (
          <ManagementTableSkeleton label="جاري تحميل المهام" />
        ) : isError && !data ? (
          <ManagementErrorState
            title="تعذّر تحميل قائمة المهام"
            onRetry={() => refetch()}
          />
        ) : tasks.length === 0 ? (
          <ManagementEmptyState
            icon={ListChecks}
            title="لا توجد مهام مطابقة"
            description={
              !isAdmin || activeTab === 'mine'
                ? 'لا توجد مهام مسندة إليك أو معني بمتابعتها حالياً ضمن الفلاتر المحددة.'
                : 'يمكنك إضافة مهمة جديدة وربطها بهدف وإسنادها لأي عضو في الفريق.'
            }
            actionLabel={isAdmin ? 'إضافة مهمة' : undefined}
            onAction={
              isAdmin
                ? () => {
                    setEditingTask(null);
                    setModalOpen(true);
                  }
                : undefined
            }
          />
        ) : viewMode === 'table' ? (
          <>
            {/* Unified Sheet Table View (مطابق لتصميم جدول الخطط التشغيلية AllPlansSheet) */}
            <div className={UNIFIED_TABLE_CLASSES.shell}>
              <table className="w-full min-w-[1260px] border-collapse">
                <thead>
                  <tr className={UNIFIED_TABLE_CLASSES.theadRow}>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[175px]`}>
                      المهمة
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[190px]`}>
                      الهدف التابعة له
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[130px]`}>
                      مرجع الهدف
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[130px]`}>
                      الخطة
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[110px]`}>
                      الإدارة / القسم
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[155px]`}>
                      المسؤول
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[120px]`}>
                      المعني بالمتابعة
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} w-20`}>
                      الأهمية
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} min-w-[135px]`}>
                      الحالة
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} w-28`}>
                      نسبة الإنجاز
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} w-28`}>
                      تاريخ الإنجاز
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} w-20`}>
                      الوزن النسبي
                    </th>
                    <th className={`${UNIFIED_TABLE_CLASSES.th} w-24`}>
                      الموازنة
                    </th>
                    {isAdmin && (
                      <th className={`${UNIFIED_TABLE_CLASSES.th} w-24`}>
                        إجراءات
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className={UNIFIED_TABLE_CLASSES.tbody}>
                  {(() => {
                    let groupIdx = -1;
                    let prevGroupKey = '';
                    return tasks.map((t, idx) => {
                      const groupKey = t.goalId ? `goal:${t.goalId}` : `standalone:${t.id}`;
                      const isGroupStart = idx === 0 || groupKey !== prevGroupKey;
                      if (isGroupStart) {
                        groupIdx++;
                        prevGroupKey = groupKey;
                      }
                      const bg = GROUP_BG[groupIdx % GROUP_BG.length];
                      const accentColor = GROUP_ACCENTS[groupIdx % GROUP_ACCENTS.length];
                      const impMeta = IMPORTANCE_META[t.importance] || IMPORTANCE_META.normal;
                      const stMeta = STATUS_META[t.status] || STATUS_META.not_started;
                      const matchedMember = findMatchedMember(t);
                      const assigneeSelectValue = matchedMember?.id || t.assigneeName || '';
                      const displayProgress = draftProgress[t.id] ?? t.progress;

                      return (
                        <tr
                          key={t.id}
                          style={{ backgroundColor: bg }}
                          className={`${isGroupStart ? 'border-t border-t-gray-300' : ''} ${UNIFIED_TABLE_CLASSES.tr}`}
                        >
                          {/* المهمة */}
                          <td
                            style={{ backgroundColor: bg, borderInlineStart: `4px solid ${accentColor}` }}
                            className={`${UNIFIED_TABLE_CLASSES.td} text-right font-semibold text-gray-900 leading-relaxed`}
                          >
                            <div className="line-clamp-2" title={t.title}>
                              {t.title}
                            </div>
                          </td>

                          {/* الهدف التابعة له */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} text-right text-gray-800`}>
                            {t.isStandalone ? (
                              <span className={`${UNIFIED_PILL_BASE} bg-white/80 text-gray-600 border-gray-300/80`}>
                                مستقلة
                              </span>
                            ) : (
                              <div className="line-clamp-2 font-medium leading-relaxed" title={t.goalTitle ?? undefined}>
                                {t.goalTitle}
                              </div>
                            )}
                          </td>

                          {/* مرجع الهدف */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} text-center`}>
                            {t.isStandalone ? (
                              <span className="text-gray-400">—</span>
                            ) : (
                              renderGoalSourceBadge(
                                {
                                  source: t.goalSource,
                                  sourceType: t.goalSourceType,
                                  referenceDetail: t.goalReferenceDetail,
                                },
                                false,
                                router.asPath
                              )
                            )}
                          </td>

                          {/* الخطة */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} font-semibold`}>
                            {t.planId ? (
                              <Link
                                href={`/dashboard/plans/${t.planId}`}
                                className="text-emerald-800 hover:underline inline-flex items-center gap-1"
                              >
                                <span className="truncate max-w-[130px]" title={t.planName ?? undefined}>
                                  {t.planName}
                                </span>
                              </Link>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </td>

                          {/* الإدارة / القسم */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} font-semibold text-gray-800`}>
                            {t.departmentName || '—'}
                          </td>

                          {/* المسؤول (مع إمكانية إعادة الإسناد مباشرة) */}
                          <td className={UNIFIED_TABLE_CLASSES.td}>
                            {t.canEdit && membersList.length > 0 ? (
                              <select
                                aria-label="تغيير المسؤول"
                                title={matchedMember?.name || t.assigneeName || 'غير محدد'}
                                value={assigneeSelectValue}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const matched = membersList.find((m) => m.id === val);
                                  handleInlineUpdate(t.id, {
                                    assigneeMemberId: matched?.id || null,
                                    assigneeName: matched?.name || val || null,
                                  });
                                }}
                                className="w-full min-w-[135px] px-2 py-1 rounded-md border border-gray-300/80 bg-white/80 hover:bg-white text-xs font-medium text-gray-800 focus:outline-none focus:bg-white focus:border-emerald-600 transition-colors"
                              >
                                <option value="">—</option>
                                {t.assigneeName && !matchedMember && (
                                  <option value={t.assigneeName}>{t.assigneeName}</option>
                                )}
                                {membersList.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-medium text-gray-800 whitespace-nowrap">
                                {matchedMember?.name || t.assigneeName || '—'}
                              </span>
                            )}
                          </td>

                          {/* المعني بالمتابعة */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} text-gray-700`}>
                            {t.followerName || '—'}
                          </td>

                          {/* الأهمية */}
                          <td className={UNIFIED_TABLE_CLASSES.td}>
                            <span className={`${UNIFIED_PILL_BASE} ${impMeta.className}`}>
                              {impMeta.label}
                            </span>
                          </td>

                          {/* الحالة (تعديل سريع مباشر بنفس شكل شارات الخطط التشغيلية) */}
                          <td className={UNIFIED_TABLE_CLASSES.td}>
                            {t.canEditProgress ? (
                              <select
                                aria-label="تحديث حالة المهمة"
                                value={t.status === 'overdue' ? 'in_progress' : t.status}
                                onChange={(e) => {
                                  const nextSt = e.target.value as
                                    | 'not_started'
                                    | 'in_progress'
                                    | 'completed';
                                  handleInlineUpdate(t.id, {
                                    status: nextSt,
                                    progress:
                                      nextSt === 'completed'
                                        ? 100
                                        : nextSt === 'not_started'
                                          ? 0
                                          : t.progress || 50,
                                  });
                                }}
                                className={`${UNIFIED_PILL_BASE} py-0.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/20 ${stMeta.className}`}
                              >
                                <option value="not_started">لم تبدأ</option>
                                <option value="in_progress">
                                  {t.status === 'overdue' ? 'متأخرة (قيد الإنجاز)' : 'قيد الإنجاز'}
                                </option>
                                <option value="completed">أُنجزت</option>
                              </select>
                            ) : (
                              <span className={`${UNIFIED_PILL_BASE} ${stMeta.className}`}>
                                {stMeta.label}
                              </span>
                            )}
                          </td>

                          {/* نسبة الإنجاز */}
                          <td className={UNIFIED_TABLE_CLASSES.td}>
                            <UnifiedProgressBar
                              value={displayProgress}
                              interactive={t.canEditProgress}
                              ariaLabel={`نسبة إنجاز ${t.title}`}
                              onChange={(nextVal) =>
                                setDraftProgress((prev) => ({ ...prev, [t.id]: nextVal }))
                              }
                              onCommit={(nextVal) => commitProgressChange(t, nextVal)}
                            />
                          </td>

                          {/* تاريخ الإنجاز */}
                          <td
                            className={`${UNIFIED_TABLE_CLASSES.td} font-medium tabular-nums ${
                              t.status === 'overdue' ? 'text-rose-700 font-bold' : 'text-gray-700'
                            }`}
                          >
                            {t.dueDate ? formatDate(t.dueDate) : '—'}
                          </td>

                          {/* الوزن النسبي */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} text-gray-800 font-semibold tabular-nums`}>
                            {t.weight !== null && t.weight !== undefined
                              ? `${formatNumber(t.weight)}%`
                              : '—'}
                          </td>

                          {/* الموازنة */}
                          <td className={`${UNIFIED_TABLE_CLASSES.td} text-gray-800 font-semibold tabular-nums`}>
                            {t.cost !== null && t.cost !== undefined
                              ? formatNumber(t.cost)
                              : '—'}
                          </td>

                          {/* إجراءات */}
                          {isAdmin && (
                            <td className={UNIFIED_TABLE_CLASSES.td}>
                              <div className="inline-flex items-center gap-1">
                                {t.canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingTask(t);
                                      setModalOpen(true);
                                    }}
                                    className="p-1.5 rounded-md bg-white/75 border border-gray-200/80 text-gray-600 hover:text-emerald-700 hover:bg-white transition-colors"
                                    title="تعديل المهمة"
                                  >
                                    <Pencil size={13} />
                                  </button>
                                )}
                                {t.canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => setDeletingTask(t)}
                                    className="p-1.5 rounded-md bg-white/75 border border-gray-200/80 text-gray-600 hover:text-rose-600 hover:bg-white transition-colors"
                                    title="حذف المهمة"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>

            <ManagementPagination
              page={page}
              totalPages={totalPages}
              pageSize={PAGE_SIZE}
              totalItems={totalTasks}
              itemLabel="مهمة"
              isFetching={isFetching}
              isPlaceholderData={isPlaceholderData}
              onPageChange={setPage}
            />
          </>
        ) : (
          <>
            {/* Unified Cards View (بنفس تصميم بطاقات صفحة إدارة الأهداف) */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tasks.map((t) => {
                const impMeta = IMPORTANCE_META[t.importance] || IMPORTANCE_META.normal;
                const stMeta = STATUS_META[t.status] || STATUS_META.not_started;
                const matchedMember = findMatchedMember(t);
                const assigneeSelectValue = matchedMember?.id || t.assigneeName || '';
                const displayProgress = draftProgress[t.id] ?? t.progress;

                return (
                  <div key={t.id} className={UNIFIED_TABLE_CLASSES.card}>
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className={`${UNIFIED_PILL_BASE} ${impMeta.className}`}>
                          {impMeta.label}
                        </span>
                        {t.canEditProgress ? (
                          <select
                            aria-label="تحديث حالة المهمة"
                            value={t.status === 'overdue' ? 'in_progress' : t.status}
                            onChange={(e) => {
                              const nextSt = e.target.value as
                                | 'not_started'
                                | 'in_progress'
                                | 'completed';
                              handleInlineUpdate(t.id, {
                                status: nextSt,
                                progress:
                                  nextSt === 'completed'
                                    ? 100
                                    : nextSt === 'not_started'
                                      ? 0
                                      : t.progress || 50,
                              });
                            }}
                            className={`${UNIFIED_PILL_BASE} py-0.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${stMeta.className}`}
                          >
                            <option value="not_started">لم تبدأ</option>
                            <option value="in_progress">
                              {t.status === 'overdue' ? 'متأخرة (قيد الإنجاز)' : 'قيد الإنجاز'}
                            </option>
                            <option value="completed">أُنجزت</option>
                          </select>
                        ) : (
                          <span className={`${UNIFIED_PILL_BASE} ${stMeta.className}`}>
                            {stMeta.label}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 leading-relaxed line-clamp-2">
                        {t.title}
                      </h3>

                      <p className="text-xs text-slate-500 line-clamp-2">
                        <span className="font-semibold text-slate-600">الهدف: </span>
                        {t.isStandalone ? (
                          <span className={`${UNIFIED_PILL_BASE} bg-slate-100 text-slate-600 border-slate-200/90`}>
                            مستقلة
                          </span>
                        ) : (
                          t.goalTitle
                        )}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        {t.planId ? (
                          <Link
                            href={`/dashboard/plans/${t.planId}`}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                          >
                            <Briefcase size={12} />
                            <span className="truncate max-w-[150px]">{t.planName}</span>
                          </Link>
                        ) : (
                          <span className="text-slate-400">بدون خطة</span>
                        )}

                        {t.departmentName && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                            <Building2 size={11} className="text-slate-400" />
                            {t.departmentName}
                          </span>
                        )}

                        {t.dueDate && (
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                              t.status === 'overdue' ? 'text-rose-600 font-bold' : 'text-slate-500'
                            }`}
                          >
                            <Clock size={12} />
                            {formatDate(t.dueDate)}
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-[11px] text-slate-400 block mb-1">المسؤول</span>
                        {t.canEdit && membersList.length > 0 ? (
                          <select
                            aria-label="تغيير المسؤول"
                            value={assigneeSelectValue}
                            onChange={(e) => {
                              const val = e.target.value;
                              const matched = membersList.find((m) => m.id === val);
                              handleInlineUpdate(t.id, {
                                assigneeMemberId: matched?.id || null,
                                assigneeName: matched?.name || val || null,
                              });
                            }}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:bg-white focus:border-indigo-500"
                          >
                            <option value="">—</option>
                            {t.assigneeName && !matchedMember && (
                              <option value={t.assigneeName}>{t.assigneeName}</option>
                            )}
                            {membersList.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-slate-700">
                            {matchedMember?.name || t.assigneeName || '—'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-slate-500">نسبة الإنجاز</span>
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {formatNumber(displayProgress)}%
                          </span>
                        </div>
                        <div className="relative w-full h-2 flex items-center group/progress">
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all duration-150"
                              style={{ width: `${Math.min(100, Math.max(0, displayProgress))}%` }}
                            />
                          </div>
                          {t.canEditProgress && (
                            <input
                              type="range"
                              aria-label={`نسبة إنجاز ${t.title}`}
                              min={0}
                              max={100}
                              step={5}
                              value={displayProgress}
                              onChange={(e) => {
                                const nextVal = Number(e.target.value);
                                setDraftProgress((prev) => ({ ...prev, [t.id]: nextVal }));
                              }}
                              onMouseUp={(e) =>
                                commitProgressChange(t, Number((e.target as HTMLInputElement).value))
                              }
                              onTouchEnd={(e) =>
                                commitProgressChange(t, Number((e.target as HTMLInputElement).value))
                              }
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="truncate max-w-[140px]">
                          المتابع: {t.followerName || '—'}
                        </span>
                        <div className="flex items-center gap-1">
                          {t.canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTask(t);
                                setModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                              title="تعديل المهمة"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {t.canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeletingTask(t)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="حذف المهمة"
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

            <ManagementPagination
              page={page}
              totalPages={totalPages}
              pageSize={PAGE_SIZE}
              totalItems={totalTasks}
              itemLabel="مهمة"
              isFetching={isFetching}
              isPlaceholderData={isPlaceholderData}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* نافذة إضافة / تعديل المهمة الموحدة */}
      <TaskFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSave={handleTaskFormSave}
        mode={editingTask ? 'edit' : 'assign'}
        isEdit={Boolean(editingTask)}
        goals={goals}
        defaultGoalId={defaultGoalIdForNew || goalFilter || undefined}
        members={membersList}
        showStatusField={true}
        allowMultiAssign={true}
        allowInviteByEmail={true}
        allowStandalone={true}
        disableStandalone={Boolean(editingTask && !editingTask.isStandalone && editingTask.planSourceType === 'tool')}
        initialData={
          editingTask
            ? {
                linkType: editingTask.isStandalone ? 'standalone' : 'goal',
                goalId: editingTask.goalId ?? undefined,
                title: editingTask.title,
                dueDate: editingTask.dueDate ? editingTask.dueDate.slice(0, 10) : '',
                assignee: editingTask.assigneeName || '',
                assigneeMemberId: editingTask.assigneeMemberId,
                follower: editingTask.followerName || '',
                followerMemberId: editingTask.followerMemberId,
                weight: editingTask.weight ?? null,
                cost: editingTask.cost ?? null,
                currency: editingTask.currency || 'SAR',
                priority: editingTask.importance || 'normal',
                status: editingTask.status || 'not_started',
                progress: editingTask.progress ?? 0,
              }
            : null
        }
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deletingTask)}
        onCancel={() => setDeletingTask(null)}
        onConfirm={handleConfirmDelete}
        title="تأكيد حذف المهمة"
        message="هل أنت متأكد من رغبتك في حذف هذه المهمة؟ لا يمكن التراجع عن هذا الإجراء."
        confirmLabel="حذف المهمة"
        variant="danger"
      />
    </DashboardLayout>
  );
}
