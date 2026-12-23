import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  Plus,
  Loader2,
  AlertCircle,
  Briefcase,
  Target,
  CheckSquare,
  Clock,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api from '@/lib/axios';
import { getToolStartPath } from '@/config/tools.registry';
import {
  appendReturnTo,
  consumePlanReturnState,
  savePlanReturnState,
} from '@/utils/planReturnContext';
import { useOrgMembers } from '@/hooks/useOrg';
import { TaskFormModal, type TaskFormData } from '@/components/tasks/TaskFormModal';
import { formatDate } from '@/utils/formatters';
import {
  GROUP_BG,
  GROUP_ACCENTS,
  ROW_BATCH_SIZE,
  normalizeGoalGroups,
  sliceRowsByGoalBoundary,
  computeRowsSummary,
  cleanReferenceDetail,
} from '@/components/plans/sheetHelpers';

interface AllPlansSheetProps {
  sheet: any;
  isLoading: boolean;
  isError: boolean;
  searchQuery: string;
  filterResetKey?: string;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onLoadMore: () => void;
  isFetchingMore?: boolean;
  /** شريط البحث والفلاتر ليُثبَّت مع بطاقات الملخص أعلى الجدول أثناء التمرير */
  stickyHeader?: React.ReactNode;
}

const REF_LABEL: Record<string, { text: string; cls: string }> = {
  kpi: { text: 'KPI', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  management: { text: 'الإدارة', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  custom: { text: 'مخصص', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  swot: { text: 'تحليل SWOT', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  pest: { text: 'تحليل PEST', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  porter: { text: 'تحليل قوى بورتر الخمس', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  'feasibility-study': { text: 'دراسة الجدوى الذكية', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  need: { text: 'الإدارة', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

const IMP_LABEL: Record<string, { text: string; cls: string }> = {
  normal: { text: 'عادية', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  medium: { text: 'متوسطة', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  high: { text: 'عالية', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const ST_LABEL: Record<string, { text: string; cls: string }> = {
  completed: { text: 'أنجزت', cls: 'bg-emerald-100 text-emerald-800' },
  overdue: { text: 'متأخرة', cls: 'bg-rose-100 text-rose-800' },
  in_progress: { text: 'قيد الإنجاز', cls: 'bg-blue-100 text-blue-800' },
  not_started: { text: 'لم تبدأ', cls: 'bg-gray-100 text-gray-700' },
};

const PLAN_STATUS_PAYLOAD: Record<string, 'todo' | 'in_progress' | 'review' | 'done'> = {
  not_started: 'todo',
  todo: 'todo',
  in_progress: 'in_progress',
  overdue: 'in_progress',
  review: 'review',
  completed: 'done',
  done: 'done',
};

const PLAN_PRIORITY_PAYLOAD: Record<string, 'low' | 'medium' | 'high' | 'urgent'> = {
  normal: 'low',
  low: 'low',
  medium: 'medium',
  high: 'high',
  urgent: 'urgent',
};

const formatLatin = (n: number) => Number(n || 0).toLocaleString('en-US');

export const AllPlansSheet: React.FC<AllPlansSheetProps> = ({
  sheet,
  isLoading,
  isError,
  searchQuery,
  filterResetKey,
  hasActiveFilters,
  onClearFilters,
  onLoadMore,
  isFetchingMore = false,
  stickyHeader,
}) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [visibleRowLimit, setVisibleRowLimit] = useState(ROW_BATCH_SIZE);
  const [highlightedRowKey, setHighlightedRowKey] = useState<string | null>(null);
  const [addTaskTarget, setAddTaskTarget] = useState<{
    goalId: string;
    goalTitle: string;
    goalIndex: number;
    currentWeightSum: number;
    taskCount: number;
    planId: string;
    sourceRunId?: string;
    isSwotRunGoal: boolean;
  } | null>(null);
  const [savingTask, setSavingTask] = useState(false);

  // إعادة ضبط عدد الصفوف المرئية عند تغيّر الفلاتر أو البحث فقط (لا عند تحميل صفحة جديدة)
  useEffect(() => {
    setVisibleRowLimit(ROW_BATCH_SIZE);
  }, [filterResetKey, searchQuery]);

  const canEditAny = Boolean(sheet?.access?.canEditContent);
  const { data: orgMembersData } = useOrgMembers(canEditAny);

  const modalMembers = useMemo(() => {
    const list = Array.isArray(orgMembersData) ? orgMembersData : [];
    return list.map((m: any) => ({
      id: m.id,
      name: m.name || m.user?.name || m.email || 'عضو',
      email: m.email || m.user?.email || '',
      role: m.role,
    }));
  }, [orgMembersData]);

  const rawRows: any[] = sheet?.rows ?? [];
  const planMetas: any[] = sheet?.plans ?? [];
  const metaMap = useMemo(() => {
    const m = new Map<string, any>();
    planMetas.forEach((p) => m.set(p.id, p));
    return m;
  }, [planMetas]);

  // الصفوف المسطّحة مرتبة بثبات: الخطة ← رقم الهدف ← المهام
  const rows = useMemo(() => normalizeGoalGroups(rawRows), [rawRows]);
  const visibleRows = useMemo(
    () => sliceRowsByGoalBoundary(rows, visibleRowLimit),
    [rows, visibleRowLimit]
  );

  // استعادة موضع الصف والتمرير عند الرجوع من مرجع الهدف (SWOT / PEST / بورتر / الجدوى)
  useEffect(() => {
    if (!router.isReady || isLoading || rows.length === 0) return;
    const saved = consumePlanReturnState(router.asPath);
    if (!saved) return;

    if (saved.rowKey) {
      const targetIndex = rows.findIndex((r) => (r.goalId || r.rowId) === saved.rowKey);
      if (targetIndex >= visibleRowLimit) {
        setVisibleRowLimit(targetIndex + ROW_BATCH_SIZE);
      }
      setHighlightedRowKey(saved.rowKey);
      window.setTimeout(() => {
        const el = document.querySelector<HTMLElement>(
          `[data-goal-row-key="${CSS.escape(saved.rowKey!)}"]`
        );
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'center' });
        } else if (typeof saved.scrollY === 'number') {
          window.scrollTo({ top: saved.scrollY, behavior: 'auto' });
        }
      }, 60);
      window.setTimeout(() => setHighlightedRowKey(null), 2600);
    } else if (typeof saved.scrollY === 'number') {
      window.setTimeout(() => {
        window.scrollTo({ top: saved.scrollY!, behavior: 'auto' });
      }, 60);
    }
  }, [router.isReady, router.asPath, isLoading, rows, visibleRowLimit]);

  const hasDepartment = useMemo(
    () =>
      rows.some((r) =>
        Boolean(r.departmentName && r.departmentName.trim() !== '' && r.departmentName.trim() !== '—')
      ),
    [rows]
  );

  const colCount = hasDepartment ? 13 : 12;

  const renderRowSourceCell = (r: any) => {
    const isOrphanNoRef = !r.goalId && !r.referenceType && !r.referenceDetail && !r.sourceRun;
    if (isOrphanNoRef) {
      return <span className="text-gray-400">—</span>;
    }

    const rType =
      r.sourceType === 'custom' || r.referenceType === 'custom'
        ? 'custom'
        : r.referenceType ||
          r.source ||
          (r.sourceType === 'management'
            ? 'management'
            : r.sourceType === 'kpi'
              ? 'kpi'
              : r.toolSlug || r.sourceRun?.toolSlug) ||
          null;
    const refMeta = rType ? REF_LABEL[rType] : null;
    const detail = cleanReferenceDetail(
      r.referenceDetail ||
        (rType === 'management'
          ? r.departmentName && r.departmentName !== '—'
            ? r.departmentName
            : ''
          : rType === 'kpi' || rType === 'custom'
            ? ''
            : r.sourceRun?.title || '')
    );
    const openHref =
      (canEditAny || r.canEdit) &&
      r.sourceType !== 'management' &&
      r.sourceType !== 'kpi' &&
      r.sourceType !== 'custom' &&
      r.sourceRun?.id &&
      r.sourceRun?.toolSlug
        ? appendReturnTo(
            `${getToolStartPath(r.sourceRun.toolSlug)}?run=${r.sourceRun.id}`,
            router.asPath
          )
        : null;

    if (!refMeta && !detail) {
      return <span className="text-gray-400">—</span>;
    }

    return (
      <div className="flex flex-col items-start gap-1 max-w-[130px] text-right">
        {refMeta ? (
          openHref ? (
            <Link
              href={openHref}
              onClick={(e) => {
                e.stopPropagation();
                savePlanReturnState({
                  path: router.asPath,
                  rowKey: r.goalId || r.rowId,
                  scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
                });
              }}
              title={`فتح تحليل: ${detail || refMeta.text}`}
              className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-semibold border hover:brightness-95 transition-all ${refMeta.cls}`}
            >
              <span>{refMeta.text}</span>
              <ExternalLink size={10} className="shrink-0" />
            </Link>
          ) : (
            <span
              className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-semibold border ${refMeta.cls}`}
            >
              {refMeta.text}
            </span>
          )
        ) : null}
        {detail ? (
          <span
            className="text-[10px] text-gray-500 font-medium truncate max-w-[125px] block leading-tight"
            title={detail}
          >
            {detail}
          </span>
        ) : null}
      </div>
    );
  };

  const handleOpenAddTask = (r: any) => {
    if (!r?.goalId) return;
    const planRows = rows.filter((x) => x.planId === r.planId);
    const uniqueGoals: string[] = [];
    planRows.forEach((x) => {
      if (x.goalId && !uniqueGoals.includes(x.goalId)) uniqueGoals.push(x.goalId);
    });
    const goalIndex = Math.max(1, uniqueGoals.indexOf(r.goalId) + 1);
    const goalRows = planRows.filter((x) => x.goalId === r.goalId);
    const currentWeightSum = goalRows.reduce((s, x) => s + (x.taskId ? Number(x.weight || 0) : 0), 0);
    const taskCount = goalRows.filter((x) => Boolean(x.taskId)).length;
    const meta = metaMap.get(r.planId);
    const isSwotRunGoal = meta?.sourceType === 'tool' && meta?.toolSlug === 'swot';

    setAddTaskTarget({
      goalId: r.goalId,
      goalTitle: r.goalTitle || 'هدف تشغيلي',
      goalIndex,
      currentWeightSum,
      taskCount,
      planId: r.planId,
      sourceRunId: r.sourceRun?.id || (meta?.sourceType === 'tool' ? r.planId : undefined),
      isSwotRunGoal,
    });
  };

  const handleSaveTask = async (data: TaskFormData | TaskFormData[], addAnother: boolean) => {
    if (!addTaskTarget || savingTask) return;
    const items = Array.isArray(data) ? data : [data];
    setSavingTask(true);
    try {
      let realGoalId = addTaskTarget.goalId;

      if (addTaskTarget.isSwotRunGoal && addTaskTarget.sourceRunId) {
        if (realGoalId.startsWith('strategy-')) {
          const goalRes = await api.post(
            `/swot-goals/${addTaskTarget.sourceRunId}`,
            { goalText: addTaskTarget.goalTitle },
            { skipToast: true } as any
          );
          realGoalId =
            goalRes.data?.goal?.id ||
            goalRes.data?.data?.goal?.id ||
            goalRes.data?.data?.id ||
            realGoalId;
        }
        for (const item of items) {
          await api.post(
            `/swot-tasks/${realGoalId}`,
            { ...item, goalIndex: addTaskTarget.goalIndex },
            { skipToast: true } as any
          );
        }
      } else {
        for (const item of items) {
          const assigneeMember = modalMembers.find(
            (m) =>
              (item.assigneeMemberId && m.id === item.assigneeMemberId) ||
              m.name === item.assignee ||
              (m.email && m.email === item.assignee)
          );
          const followerMember = modalMembers.find(
            (m) =>
              (item.followerMemberId && m.id === item.followerMemberId) ||
              m.name === item.follower ||
              (m.email && m.email === item.follower)
          );
          const mappedPriority = PLAN_PRIORITY_PAYLOAD[item.priority || 'normal'] ?? 'low';
          const mappedStatus = PLAN_STATUS_PAYLOAD[item.status || 'not_started'] ?? 'todo';
          const weightVal =
            item.weight !== undefined && item.weight !== null && String(item.weight).trim() !== '' && !Number.isNaN(Number(item.weight))
              ? Number(item.weight)
              : undefined;
          const costVal =
            item.cost !== undefined && item.cost !== null && String(item.cost).trim() !== '' && !Number.isNaN(Number(item.cost))
              ? Number(item.cost)
              : undefined;

          await api.post(`/plans/${addTaskTarget.planId}/tasks`, {
            goalId: realGoalId,
            title: item.title,
            assigneeMemberId: item.assigneeMemberId || assigneeMember?.id || undefined,
            assigneeName: assigneeMember?.name || item.assignee || undefined,
            followerMemberId: item.followerMemberId || followerMember?.id || undefined,
            followerName: followerMember?.name || item.follower || undefined,
            priority: mappedPriority,
            status: mappedStatus,
            progress: Number(item.progress ?? 0),
            weight: weightVal,
            cost: costVal,
            dueDate: item.dueDate || undefined,
          });
        }
      }

      toast.success(items.length > 1 ? `تمت إضافة ${items.length} مهام بنجاح` : 'تمت إضافة المهمة بنجاح');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['plan-sheet'] }),
        queryClient.invalidateQueries({ queryKey: ['plans'] }),
        queryClient.invalidateQueries({ queryKey: ['plan'] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-goals'] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['orgOverview'] }),
        queryClient.invalidateQueries({ queryKey: ['org-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['tool-runs'] }),
      ]);
      if (!addAnother) {
        setAddTaskTarget(null);
      } else {
        setAddTaskTarget((prev) =>
          prev
            ? {
                ...prev,
                goalId: realGoalId,
                taskCount: prev.taskCount + items.length,
                currentWeightSum:
                  prev.currentWeightSum + items.reduce((s, x) => s + Number(x.weight || 0), 0),
              }
            : null
        );
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'تعذّر إضافة المهمة، حاول مرة أخرى');
    } finally {
      setSavingTask(false);
    }
  };

  if (isLoading && !sheet) {
    return (
      <div className="space-y-4" dir="rtl">
        {stickyHeader && (
          <div className="md:sticky md:top-16 z-30 -mx-4 px-4 md:-mx-8 md:px-8 pt-2 pb-2 bg-gray-50/95 backdrop-blur-md">
            {stickyHeader}
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 p-4 animate-pulse">
              <div className="h-3 bg-gray-200 rounded w-16 mb-2" />
              <div className="h-6 bg-gray-100 rounded w-12" />
            </div>
          ))}
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3 animate-pulse">
          <div className="h-9 bg-emerald-100/60 rounded-xl w-full" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 bg-gray-100 rounded-lg w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4" dir="rtl">
        {stickyHeader && (
          <div className="md:sticky md:top-16 z-30 -mx-4 px-4 md:-mx-8 md:px-8 pt-2 pb-2 bg-gray-50/95 backdrop-blur-md">
            {stickyHeader}
          </div>
        )}
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex items-center gap-3">
          <AlertCircle size={20} className="shrink-0" />
          <span className="font-medium">حدث خطأ أثناء تحميل الجدول الشامل للخطط.</span>
        </div>
      </div>
    );
  }

  const fallbackSummary = computeRowsSummary(rows);
  const distinctPlansCount = new Set(rows.map((r) => r.planId).filter(Boolean)).size;
  const summary = sheet?.summary ?? {
    totalPlans: distinctPlansCount,
    totalGoals: sheet?.totals?.goals ?? fallbackSummary.totalGoals,
    totalTasks: fallbackSummary.totalTasks,
    overdueTasks: fallbackSummary.overdueTasks,
    avgProgress: fallbackSummary.avgProgress,
    totalBudget: sheet?.totals?.budget ?? fallbackSummary.totalBudget,
  };

  const summaryCards = [
    { label: 'إجمالي الخطط', value: formatLatin(summary.totalPlans), icon: Briefcase, cls: 'text-emerald-600 bg-emerald-50' },
    { label: 'الأهداف', value: formatLatin(summary.totalGoals), icon: Target, cls: 'text-sky-600 bg-sky-50' },
    { label: 'المهام', value: formatLatin(summary.totalTasks), icon: CheckSquare, cls: 'text-indigo-600 bg-indigo-50' },
    { label: 'المتأخرة', value: formatLatin(summary.overdueTasks), icon: Clock, cls: 'text-rose-600 bg-rose-50' },
    { label: 'متوسط الإنجاز', value: `${formatLatin(summary.avgProgress)}%`, icon: TrendingUp, cls: 'text-amber-600 bg-amber-50' },
    { label: 'إجمالي الموازنة', value: formatLatin(summary.totalBudget), icon: Wallet, cls: 'text-teal-600 bg-teal-50' },
  ];

  const hasMoreLoadedRows = visibleRows.length < rows.length;
  const hasMoreServerPlans = Boolean(sheet?.pagination?.hasMore);

  const handleLoadMoreClick = () => {
    if (hasMoreLoadedRows) {
      setVisibleRowLimit((prev) => prev + ROW_BATCH_SIZE);
      return;
    }
    if (hasMoreServerPlans) {
      setVisibleRowLimit((prev) => Math.max(prev + ROW_BATCH_SIZE, rows.length + ROW_BATCH_SIZE));
      onLoadMore();
    }
  };

  const th =
    'bg-brand-navy text-white font-semibold text-xs px-3 py-2.5 border border-white/10 whitespace-nowrap sticky top-0 z-20 text-center';
  const td = 'border border-line px-3 py-2 text-xs text-ink align-middle text-center';

  return (
    <div dir="rtl" className="space-y-4 pb-12">
      {/* شريط الفلاتر وبطاقات الملخص — مثبّتان أعلى الشاشة أثناء التمرير لسهولة الوصول */}
      <div className="md:sticky md:top-16 z-30 -mx-4 px-4 md:-mx-8 md:px-8 pt-2 pb-3 bg-gray-50/95 backdrop-blur-md border-b border-gray-200/70 space-y-3">
        {stickyHeader}

        {/* بطاقات الملخص أعلى الجدول — محسوبة من كامل البيانات المصفّاة */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {summaryCards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="bg-white rounded-2xl border border-gray-100 p-3 shadow-xs flex items-center gap-2.5"
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${c.cls}`}>
                  <Icon size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-gray-500 font-medium truncate">{c.label}</p>
                  <p className="text-sm font-bold text-gray-900 tabular-nums">{c.value}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-3xl border border-gray-100 p-12 text-center flex flex-col items-center justify-center">
          <Briefcase size={32} className="text-gray-300 mb-3" />
          <h3 className="text-lg font-bold text-gray-900 mb-1">
            {hasActiveFilters ? 'لا توجد صفوف مطابقة للفلاتر' : 'لا توجد خطط لعرضها'}
          </h3>
          <p className="text-gray-500 text-sm mb-4">
            {hasActiveFilters
              ? 'جرّب تغيير البحث أو إزالة بعض الفلاتر.'
              : 'ستظهر هنا جميع الخطط التشغيلية وأهدافها ومهامها.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-brand-blue-light text-brand-blue border border-brand-blue-border hover:bg-indigo-100 transition-colors"
            >
              مسح الفلاتر
            </button>
          )}
        </div>
      ) : (
        <>
          {/* الجدول المسطّح لجميع الخطط */}
          <div className="overflow-auto max-h-[68vh] rounded-xl border border-gray-300 bg-white shadow-sm">
            <table className="w-full border-collapse min-w-[1180px]">
              <thead>
                <tr>
                  <th className={`${th} min-w-[150px]`}>الخطة</th>
                  {hasDepartment && <th className={`${th} min-w-[105px]`}>الإدارة / القسم</th>}
                  <th className={`${th} min-w-[200px]`}>الهدف</th>
                  <th className={`${th} min-w-[130px] max-w-[140px]`}>مرجع الهدف</th>
                  <th className={`${th} min-w-[165px]`}>المهمة</th>
                  <th className={`${th} min-w-[75px]`}>وزنها النسبي</th>
                  <th className={`${th} min-w-[100px]`}>المسؤول</th>
                  <th className={`${th} min-w-[100px]`}>المعني بالمتابعة</th>
                  <th className={`${th} min-w-[80px]`}>الأهمية</th>
                  <th className={`${th} min-w-[90px]`}>الحالة</th>
                  <th className={`${th} min-w-[85px]`}>نسبة الإنجاز</th>
                  <th className={`${th} min-w-[100px]`}>نسبة إنجاز الهدف</th>
                  <th className={`${th} min-w-[90px]`}>الموازنة</th>
                </tr>
              </thead>

              <tbody>
                {visibleRows.map((r) => {
                  const bg = GROUP_BG[r.groupIndex % GROUP_BG.length];
                  const accentColor = GROUP_ACCENTS[r.groupIndex % GROUP_ACCENTS.length];
                  const imp = r.importance ? IMP_LABEL[r.importance] : null;
                  const st = r.status ? ST_LABEL[r.status] : null;
                  const span = r.isGroupStart ? { rowSpan: r.groupSize } : null;
                  const gs = r.isGroupStart ? 'border-t border-t-gray-300' : '';
                  const meta = metaMap.get(r.planId);
                  const planHref =
                    meta?.sourceType === 'tool'
                      ? `/dashboard/plans/${r.planId}?source=tool`
                      : `/dashboard/plans/${r.planId}`;
                  const canEditPlan = Boolean(meta?.canEditContent ?? r.canEdit);

                  const rowKey = r.goalId || r.rowId;
                  const isHighlighted = highlightedRowKey === rowKey;

                  return (
                    <tr
                      key={`${r.planId}:${r.rowId}`}
                      data-goal-row-key={rowKey}
                      style={{ backgroundColor: bg }}
                      className={`${gs} hover:brightness-98 transition-all ${
                        isHighlighted ? 'ring-2 ring-inset ring-brand-blue/60' : ''
                      }`}
                    >
                      {span && (
                        <td
                          {...span}
                          style={{ backgroundColor: bg, borderInlineStart: `4px solid ${accentColor}` }}
                          className={`${td} text-right font-semibold`}
                        >
                          {r.planId ? (
                            <Link href={planHref} className="text-brand-blue hover:underline font-semibold">
                              {r.planName || '—'}
                            </Link>
                          ) : (
                            <span>{r.planName || '—'}</span>
                          )}
                        </td>
                      )}

                      {hasDepartment && span && (
                        <td {...span} style={{ backgroundColor: bg }} className={`${td} font-semibold`}>
                          {r.departmentName && r.departmentName.trim() !== '' ? r.departmentName : '—'}
                        </td>
                      )}

                      {span && (
                        <td
                          {...span}
                          style={{ backgroundColor: bg }}
                          className={`${td} text-right font-semibold text-gray-900`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span>{r.goalTitle || '—'}</span>
                            {canEditPlan && r.goalId && (
                              <button
                                type="button"
                                onClick={() => handleOpenAddTask(r)}
                                title="إضافة مهام لهذا الهدف"
                                aria-label="إضافة مهام لهذا الهدف"
                                className="print:hidden shrink-0 inline-flex items-center justify-center w-5 h-5 rounded border border-brand-blue-border bg-surface text-brand-blue hover:bg-brand-blue-light transition-colors"
                              >
                                <Plus size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      )}

                      {span && (
                        <td
                          {...span}
                          style={{ backgroundColor: bg }}
                          className={`${td} max-w-[140px] text-right align-middle`}
                        >
                          {renderRowSourceCell(r)}
                        </td>
                      )}

                      <td
                        className={`${td} text-right`}
                        title={r.dueDate ? `الاستحقاق: ${formatDate(r.dueDate)}` : undefined}
                      >
                        {r.taskId ? (
                          <span>{r.meansTitle || '—'}</span>
                        ) : (
                          <span className="text-gray-400 text-xs">— بلا مهام —</span>
                        )}
                      </td>

                      <td className={td}>
                        {r.taskId && r.weight !== null && r.weight !== undefined ? `${formatLatin(r.weight)}%` : '—'}
                      </td>
                      <td className={td}>{r.assigneeName || '—'}</td>
                      <td className={td}>{r.followerName || '—'}</td>
                      <td className={td}>
                        {imp ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${imp.cls}`}
                          >
                            {imp.text}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={td}>
                        {st ? (
                          <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${st.cls}`}>
                            {st.text}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={td}>
                        {r.progress !== null && r.progress !== undefined ? `${formatLatin(r.progress)}%` : '—'}
                      </td>

                      {span && (
                        <td {...span} style={{ backgroundColor: bg }} className={`${td} font-bold`}>
                          <div className="flex flex-col items-center gap-0.5">
                            <span>{formatLatin(r.goalProgress ?? 0)}%</span>
                            <span className="w-12 h-1 rounded-full bg-white/70 overflow-hidden">
                              <span
                                className="block h-full bg-emerald-500"
                                style={{ width: `${Math.min(100, Math.max(0, Number(r.goalProgress || 0)))}%` }}
                              />
                            </span>
                          </div>
                        </td>
                      )}

                      <td className={`${td} font-semibold`}>
                        {r.taskId && r.budget !== null && r.budget !== undefined ? formatLatin(r.budget) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr className="bg-emerald-100 font-bold text-emerald-950 border-t-2 border-emerald-300">
                  <td
                    colSpan={colCount - 1}
                    className="sticky bottom-0 z-10 bg-emerald-100 px-4 py-3 text-sm text-center border-t-2 border-emerald-300"
                  >
                    مجموع الموازنة
                  </td>
                  <td className="sticky bottom-0 z-10 bg-emerald-100 px-3 py-3 text-sm text-center border-t-2 border-emerald-300 tabular-nums">
                    {formatLatin(summary.totalBudget)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* تحميل المزيد من الصفوف أو الخطط */}
          {(hasMoreLoadedRows || hasMoreServerPlans) && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={isFetchingMore}
                onClick={handleLoadMoreClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-line bg-surface text-ink hover:bg-surface-subtle hover:border-line-strong text-xs sm:text-sm font-semibold transition-colors shadow-sm disabled:opacity-60"
              >
                {isFetchingMore && <Loader2 size={15} className="animate-spin" />}
                <span>
                  {hasMoreLoadedRows
                    ? `تحميل المزيد (عرض ${formatLatin(visibleRows.length)} من ${formatLatin(rows.length)} صف${
                        hasMoreServerPlans
                          ? ` • ${formatLatin(sheet.plans?.length ?? 0)} من ${formatLatin(sheet.pagination.totalPlans)} خطة`
                          : ''
                      })`
                    : `تحميل المزيد (${formatLatin(sheet.plans?.length ?? 0)} من ${formatLatin(sheet.pagination.totalPlans)} خطة)`}
                </span>
              </button>
            </div>
          )}
        </>
      )}

      {/* نافذة إضافة مهمة للأهداف الفارغة */}
      {addTaskTarget && (
        <TaskFormModal
          open={true}
          onClose={() => {
            if (!savingTask) setAddTaskTarget(null);
          }}
          onSave={handleSaveTask}
          mode="add"
          initialData={null}
          goalId={addTaskTarget.goalId}
          goalText={addTaskTarget.goalTitle}
          goalIndex={addTaskTarget.goalIndex}
          taskIndex={addTaskTarget.taskCount + 1}
          currentWeightSum={addTaskTarget.currentWeightSum}
          members={modalMembers}
        />
      )}
    </div>
  );
};

export default AllPlansSheet;
