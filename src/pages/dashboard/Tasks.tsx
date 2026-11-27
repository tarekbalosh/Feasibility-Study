import React, { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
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
import { formatDate, formatNumber } from '@/utils/formatters';
import { toast } from 'react-hot-toast';
import {
  ListChecks,
  Plus,
  Download,
  User,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  Target,
  Pencil,
  Trash2,
  Loader2,
  Clock,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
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
    className: 'bg-red-50 text-red-700 border-red-200',
    dotColor: '#EF4444',
  },
  medium: {
    label: 'متوسطة',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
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
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  in_progress: {
    label: 'قيد الإنجاز',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  not_started: {
    label: 'لم تبدأ',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  overdue: {
    label: 'متأخرة',
    className: 'bg-red-50 text-red-700 border-red-200',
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

  const [activeTab, setActiveTab] = useState<'all' | 'mine' | 'overdue'>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [importanceFilter, setImportanceFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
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
    if (router.query.tab === 'mine' || router.query.tab === 'overdue') {
      setActiveTab(router.query.tab);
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
    if (typeof router.query.source === 'string') setSourceFilter(router.query.source);
    if (router.query.action === 'new') {
      setMetaRequested(true);
      setModalOpen(true);
    }
  }, [router.isReady, router.query]);

  const queryParams = useMemo(
    () => ({
      q: debouncedSearch || undefined,
      tab: activeTab,
      assignee: assigneeFilter || undefined,
      status: statusFilter || undefined,
      importance: importanceFilter || undefined,
      planId: planFilter || undefined,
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
  const { data: orgMembers } = useOrgMembers(isSessionReady);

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
    membersList.forEach((m) => map.set(m.id, m.name));
    tasks.forEach((t) => {
      if (t.assigneeMemberId && t.assigneeName) map.set(t.assigneeMemberId, t.assigneeName);
      else if (t.assigneeName) map.set(t.assigneeName, t.assigneeName);
    });
    return Array.from(map.entries()).map(([value, label]) => ({
      value,
      label,
      initials: label.trim().slice(0, 2),
    }));
  }, [membersList, tasks]);

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

  const filterConfigs: FilterItemConfig[] = useMemo(
    () => [
      {
        key: 'assignee',
        label: 'المسؤول',
        type: 'select',
        icon: User,
        isAllOptionLabel: 'كل المسؤولين',
        options: assigneeFilterOptions,
        searchThreshold: 5,
      },
      {
        key: 'status',
        label: 'الحالة',
        type: 'select',
        icon: CheckCircle2,
        isAllOptionLabel: 'كل الحالات',
        options: [
          { value: 'completed', label: 'أُنجزت', dotColor: '#10B981' },
          { value: 'in_progress', label: 'قيد الإنجاز', dotColor: '#3B82F6' },
          { value: 'not_started', label: 'لم تبدأ', dotColor: '#94A3B8' },
          { value: 'overdue', label: 'متأخرة', dotColor: '#EF4444' },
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
    [assigneeFilterOptions, plans, goals, planFilter, sourceFilterConfig]
  );

  const filterValues: FilterValues = useMemo(
    () => ({
      assignee: assigneeFilter,
      status: statusFilter,
      importance: importanceFilter,
      planId: planFilter,
      goalId: goalFilter,
      linkType: linkTypeFilter,
      source: sourceFilter,
      dateRange,
    }),
    [assigneeFilter, statusFilter, importanceFilter, planFilter, goalFilter, linkTypeFilter, sourceFilter, dateRange]
  );

  const handleFilterChange = (key: string, val: any) => {
    setPage(1);
    if (key === 'assignee') setAssigneeFilter(val || '');
    else if (key === 'status') setStatusFilter(val || '');
    else if (key === 'importance') setImportanceFilter(val || '');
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
        <title>إدارة المهام | جدوى</title>
      </Head>

      <div className="space-y-6" dir="rtl">
        {/* Top Header + Quick Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          {/* Quick Tabs: كل المهام | مهامي | المتأخرة */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="تبويبات المهام السريعة">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onMouseEnter={() => prefetchTab('all')}
              onFocus={() => prefetchTab('all')}
              onClick={() => {
                setActiveTab('all');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'all'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ListChecks size={15} />
              <span>كل المهام</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeTab === 'all' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700'
                }`}
              >
                {formatNumber(counts.all)}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mine'}
              onMouseEnter={() => prefetchTab('mine')}
              onFocus={() => prefetchTab('mine')}
              onClick={() => {
                setActiveTab('mine');
                setAssigneeFilter('');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'mine'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <User size={15} />
              <span>مهامي</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeTab === 'mine' ? 'bg-indigo-700 text-white' : 'bg-white text-indigo-700'
                }`}
              >
                {formatNumber(counts.mine)}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overdue'}
              onMouseEnter={() => prefetchTab('overdue')}
              onFocus={() => prefetchTab('overdue')}
              onClick={() => {
                setActiveTab('overdue');
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'overdue'
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Clock size={15} />
              <span>المتأخرة</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                  activeTab === 'overdue' ? 'bg-red-700 text-white' : 'bg-white text-red-600'
                }`}
              >
                {formatNumber(counts.overdue)}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting || tasks.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-emerald-700 bg-white border border-emerald-300 hover:bg-emerald-50 disabled:opacity-50 transition-colors"
            >
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              <span>تصدير إلى Excel</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-xs"
            >
              <Plus size={16} />
              <span>إضافة مهمة</span>
            </button>
          </div>
        </div>

        {/* FilterBar (مثبّت في الأعلى عند التمرير، ويحمّل قوائم الفلاتر المساعدة كسولاً عند التفاعل) */}
        <div
          onMouseEnter={() => { if (!metaRequested) setMetaRequested(true); }}
          onFocus={() => { if (!metaRequested) setMetaRequested(true); }}
          className="sticky top-16 z-30 bg-white/95 backdrop-blur-sm p-3 sm:p-5 rounded-2xl border border-slate-200/80 shadow-sm"
        >
          <FilterBar
            filters={filterConfigs}
            values={filterValues}
            onChange={handleFilterChange}
            onClearAll={handleClearAll}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="ابحث في عنوان المهمة، الهدف، الخطة، أو المسؤول..."
            totalResults={totalTasks}
            resultsLabel="مهمة"
            isLoading={isFetching}
            className="mb-0!"
          />
        </div>

        {/* Table Content — Skeleton rows بدون اهتزاز تخطيط */}
        {!isSessionReady || (isLoading && !data) ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden" aria-busy="true" aria-label="جاري تحميل المهام">
            <div className="hidden md:block">
              <div className="h-11 bg-emerald-800/90" />
              <div className="divide-y divide-slate-100">
                {Array.from({ length: 7 }).map((_, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-3 px-4 py-4 items-center animate-pulse">
                    <div className="col-span-3 h-4 bg-slate-200 rounded-md" />
                    <div className="col-span-2 h-3.5 bg-slate-100 rounded-md" />
                    <div className="col-span-2 h-3.5 bg-slate-100 rounded-md" />
                    <div className="col-span-2 h-6 bg-slate-100 rounded-lg" />
                    <div className="col-span-2 h-4 bg-slate-200 rounded-full" />
                    <div className="col-span-1 h-4 bg-slate-100 rounded-md" />
                  </div>
                ))}
              </div>
            </div>
            <div className="md:hidden p-3 space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="rounded-xl border border-slate-100 p-4 space-y-3 animate-pulse">
                  <div className="h-4 w-3/4 bg-slate-200 rounded-md" />
                  <div className="h-3 w-1/2 bg-slate-100 rounded-md" />
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <div className="h-8 bg-slate-100 rounded-lg" />
                    <div className="h-8 bg-slate-100 rounded-lg" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : isError && !data ? (
          <div className="bg-white rounded-2xl border border-red-200 p-10 text-center flex flex-col items-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-3">
              <AlertCircle size={22} />
            </div>
            <p className="text-sm font-bold text-slate-900 mb-1">تعذّر تحميل قائمة المهام</p>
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
        ) : tasks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
              <ListChecks size={26} />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1">لا توجد مهام مطابقة</h3>
            <p className="text-xs text-slate-500 max-w-md mb-5">
              {activeTab === 'mine'
                ? 'لا توجد مهام مسندة إليك حالياً ضمن الفلاتر المحددة.'
                : 'يمكنك إضافة مهمة جديدة وربطها بهدف وإسنادها لأي عضو في الفريق.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
            >
              <Plus size={15} />
              <span>إضافة مهمة</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile & Small Tablet Cards View */}
            <div className="md:hidden space-y-3">
              {tasks.map((t) => {
                const impMeta = IMPORTANCE_META[t.importance] || IMPORTANCE_META.normal;
                const stMeta = STATUS_META[t.status] || STATUS_META.not_started;
                const matchedMember = findMatchedMember(t);
                const assigneeSelectValue = matchedMember?.id || t.assigneeName || '';
                const displayProgress = draftProgress[t.id] ?? t.progress;

                return (
                  <div
                    key={t.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {t.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                          <span className="font-semibold text-slate-600">الهدف: </span>
                          {t.isStandalone ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold">
                              مستقلة
                            </span>
                          ) : (
                            t.goalTitle
                          )}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${impMeta.className}`}
                      >
                        {impMeta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {t.planId && (
                        <Link
                          href={`/dashboard/plans/${t.planId}`}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline bg-indigo-50 px-2.5 py-1 rounded-lg"
                        >
                          <Briefcase size={12} />
                          <span className="truncate max-w-[180px]">{t.planName}</span>
                        </Link>
                      )}
                      {t.dueDate && (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 ${
                            t.status === 'overdue' ? 'text-red-600 font-bold border-red-200 bg-red-50' : 'text-slate-600'
                          }`}
                        >
                          <Clock size={12} />
                          {formatDate(t.dueDate)}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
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
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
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
                          <span className="font-semibold text-slate-700">
                            {t.assigneeName || '—'}
                          </span>
                        )}
                      </div>

                      <div>
                        <span className="text-[11px] text-slate-400 block mb-1">الحالة</span>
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
                            className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-bold border ${stMeta.className}`}
                          >
                            <option value="not_started">لم تبدأ</option>
                            <option value="in_progress">
                              {t.status === 'overdue' ? 'متأخرة (قيد الإنجاز)' : 'قيد الإنجاز'}
                            </option>
                            <option value="completed">أُنجزت</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${stMeta.className}`}
                          >
                            {stMeta.label}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-2 flex-1">
                        <span className="text-[11px] text-slate-500 shrink-0">الإنجاز:</span>
                        {t.canEditProgress ? (
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={displayProgress}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              setDraftProgress((prev) => ({ ...prev, [t.id]: nextVal }));
                            }}
                            onMouseUp={(e) => {
                              commitProgressChange(t, Number((e.target as HTMLInputElement).value));
                            }}
                            onTouchEnd={(e) => {
                              commitProgressChange(t, Number((e.target as HTMLInputElement).value));
                            }}
                            onKeyUp={(e) => {
                              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
                                commitProgressChange(t, Number((e.target as HTMLInputElement).value));
                              }
                            }}
                            className="flex-1 accent-emerald-600 cursor-pointer"
                          />
                        ) : null}
                        <span className="text-xs font-bold text-slate-800 shrink-0 tabular-nums">
                          {formatNumber(displayProgress)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {t.canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTask(t);
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                            title="تعديل المهمة"
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                        {t.canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletingTask(t)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50"
                            title="حذف المهمة"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop & Large Tablet Table View */}
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1280px] text-right border-collapse">
                  <thead>
                    <tr className="bg-emerald-800 text-white text-xs font-bold">
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[180px]">
                        المهمة
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[190px]">
                        الهدف التابعة له
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[140px]">
                        الخطة
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[175px]">
                        المسؤول
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[135px]">
                        المعني بالمتابعة
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[90px] text-center">
                        الأهمية
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[145px] text-center">
                        الحالة
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[145px] text-center">
                        نسبة الإنجاز
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[105px] text-center">
                        تاريخ الإنجاز
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[90px] text-center">
                        الوزن النسبي
                      </th>
                      <th className="py-3.5 px-3.5 border-l border-emerald-700/60 min-w-[95px] text-center">
                        الموازنة
                      </th>
                      <th className="py-3.5 px-3.5 min-w-[85px] text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {tasks.map((t) => {
                      const impMeta = IMPORTANCE_META[t.importance] || IMPORTANCE_META.normal;
                      const stMeta = STATUS_META[t.status] || STATUS_META.not_started;
                      const matchedMember = findMatchedMember(t);
                      const assigneeSelectValue = matchedMember?.id || t.assigneeName || '';
                      const displayProgress = draftProgress[t.id] ?? t.progress;

                      return (
                        <tr
                          key={t.id}
                          className="hover:bg-emerald-50/30 transition-colors"
                        >
                          {/* المهمة */}
                          <td className="py-3 px-3.5 font-bold text-slate-900">
                            <div className="line-clamp-2" title={t.title}>
                              {t.title}
                            </div>
                          </td>

                          {/* الهدف التابعة له */}
                          <td className="py-3 px-3.5 text-slate-700">
                            {t.isStandalone ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold">
                                مستقلة
                              </span>
                            ) : (
                              <div className="line-clamp-2 font-medium" title={t.goalTitle ?? undefined}>
                                {t.goalTitle}
                              </div>
                            )}
                          </td>

                          {/* الخطة */}
                          <td className="py-3 px-3.5">
                            {t.planId ? (
                              <Link
                                href={`/dashboard/plans/${t.planId}`}
                                className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                              >
                                <Briefcase size={12} className="shrink-0" />
                                <span className="truncate max-w-[130px]" title={t.planName ?? undefined}>
                                  {t.planName}
                                </span>
                              </Link>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          {/* المسؤول (مع إمكانية إعادة الإسناد مباشرة) */}
                          <td className="py-3 px-3.5">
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
                                className="w-full min-w-[145px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600"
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
                              <span className="font-semibold text-slate-700 whitespace-nowrap">
                                {matchedMember?.name || t.assigneeName || '—'}
                              </span>
                            )}
                          </td>

                          {/* المعني بالمتابعة */}
                          <td className="py-3 px-3.5 text-slate-600">
                            {t.followerName || '—'}
                          </td>

                          {/* الأهمية */}
                          <td className="py-3 px-3.5 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${impMeta.className}`}
                            >
                              {impMeta.label}
                            </span>
                          </td>

                          {/* الحالة (تعديل سريع مباشر) */}
                          <td className="py-3 px-3.5 text-center">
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
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold border focus:outline-none ${stMeta.className}`}
                              >
                                <option value="not_started">لم تبدأ</option>
                                <option value="in_progress">
                                  {t.status === 'overdue' ? 'متأخرة (قيد الإنجاز)' : 'قيد الإنجاز'}
                                </option>
                                <option value="completed">أُنجزت</option>
                              </select>
                            ) : (
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${stMeta.className}`}
                              >
                                {stMeta.label}
                              </span>
                            )}
                          </td>

                          {/* نسبة الإنجاز (تعديل سريع مباشر مع تحديث فوري) */}
                          <td className="py-3 px-3.5 text-center">
                            {t.canEditProgress ? (
                              <div className="flex items-center justify-center gap-1.5">
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={5}
                                  value={displayProgress}
                                  onChange={(e) => {
                                    const nextVal = Number(e.target.value);
                                    setDraftProgress((prev) => ({ ...prev, [t.id]: nextVal }));
                                  }}
                                  onMouseUp={(e) => {
                                    commitProgressChange(t, Number((e.target as HTMLInputElement).value));
                                  }}
                                  onTouchEnd={(e) => {
                                    commitProgressChange(t, Number((e.target as HTMLInputElement).value));
                                  }}
                                  onKeyUp={(e) => {
                                    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
                                      commitProgressChange(t, Number((e.target as HTMLInputElement).value));
                                    }
                                  }}
                                  className="w-16 accent-emerald-600 cursor-pointer"
                                  title="اسحب لتحديث نسبة الإنجاز"
                                />
                                <span className="font-bold text-slate-800 w-9 text-left tabular-nums">
                                  {formatNumber(displayProgress)}%
                                </span>
                              </div>
                            ) : (
                              <span className="font-bold text-slate-800 tabular-nums">
                                {formatNumber(t.progress)}%
                              </span>
                            )}
                          </td>

                          {/* تاريخ الإنجاز */}
                          <td
                            className={`py-3 px-3.5 text-center font-medium ${
                              t.status === 'overdue' ? 'text-red-600 font-bold' : 'text-slate-600'
                            }`}
                          >
                            {t.dueDate ? formatDate(t.dueDate) : '—'}
                          </td>

                          {/* الوزن النسبي */}
                          <td className="py-3 px-3.5 text-center text-slate-700 font-semibold">
                            {t.weight !== null && t.weight !== undefined
                              ? `${formatNumber(t.weight)}%`
                              : '—'}
                          </td>

                          {/* الموازنة */}
                          <td className="py-3 px-3.5 text-center text-slate-700 font-semibold">
                            {t.cost !== null && t.cost !== undefined
                              ? formatNumber(t.cost)
                              : '—'}
                          </td>

                          {/* إجراءات */}
                          <td className="py-3 px-3.5 text-center">
                            <div className="inline-flex items-center gap-1">
                              {t.canEdit && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTask(t);
                                    setModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                  title="تعديل المهمة"
                                >
                                  <Pencil size={14} />
                                </button>
                              )}
                              {t.canDelete && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingTask(t)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="حذف المهمة"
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

            {/* ترقيم الصفحات (Pagination) */}
            {totalPages > 1 && (
              <div
                className={`flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-xs text-xs transition-opacity ${
                  isPlaceholderData ? 'opacity-60' : 'opacity-100'
                }`}
              >
                <span className="text-slate-500 font-medium">
                  عرض {formatNumber((page - 1) * PAGE_SIZE + 1)}–
                  {formatNumber(Math.min(page * PAGE_SIZE, totalTasks))} من أصل{' '}
                  {formatNumber(totalTasks)} مهمة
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
