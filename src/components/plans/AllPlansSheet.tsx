import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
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
import { useOrgMembers } from '@/hooks/useOrg';
import { TaskModal, TaskFormData } from '@/components/tools/swot/tasks/TaskModal';

interface AllPlansSheetProps {
  sheet: any;
  isLoading: boolean;
  isError: boolean;
  searchQuery: string;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onLoadMore: () => void;
  isFetchingMore?: boolean;
}

const GROUP_BG = ['#f3f9d2', '#dff3e4', '#dbeefb', '#fde9d6', '#eee1f7', '#fce6e6'];
const GROUP_ACCENTS = ['#059669', '#0284c7', '#d97706', '#7c3aed', '#db2777', '#0d9488'];

const REF_LABEL: Record<string, { text: string; cls: string }> = {
  kpi: { text: 'KPIs', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  swot: { text: 'SWOT', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  need: { text: 'الاحتياج', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
};

const TOOL_LABEL: Record<string, string> = {
  swot: 'تحليل SWOT',
  pest: 'تحليل PEST',
  porter: 'قوى بورتر',
  'feasibility-study': 'دراسة الجدوى',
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

const formatLatin = (n: number) => Number(n || 0).toLocaleString('en-US');

interface RefGroup {
  key: string;
  referenceType: string | null;
  referenceDetail: string;
  rows: any[];
}

interface PlanGroup {
  planId: string;
  planName: string;
  departmentName: string;
  toolSlug: string | null;
  sourceType: 'plan' | 'tool';
  canEditContent: boolean;
  refGroups: RefGroup[];
  goalCount: number;
  taskCount: number;
  avgProgress: number;
  totalBudget: number;
  accentColor: string;
}

type VirtualItem =
  | { type: 'plan-header'; key: string; pg: PlanGroup; collapsed: boolean }
  | { type: 'ref-header'; key: string; rg: RefGroup }
  | { type: 'row'; key: string; r: any; planHref: string; canEditPlan: boolean };

const ROW_HEIGHT = 48;
const VIRTUALIZE_THRESHOLD = 60;
const OVERSCAN = 10;

export const AllPlansSheet: React.FC<AllPlansSheetProps> = ({
  sheet,
  isLoading,
  isError,
  searchQuery,
  hasActiveFilters,
  onClearFilters,
  onLoadMore,
  isFetchingMore = false,
}) => {
  const queryClient = useQueryClient();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(560);

  // الحالة الافتراضية: كل الخطط مطوية ما عدا الأولى
  const [collapsedPlans, setCollapsedPlans] = useState<Record<string, boolean>>({});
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

  const rows: any[] = sheet?.rows ?? [];
  const planMetas: any[] = sheet?.plans ?? [];
  const metaMap = useMemo(() => {
    const m = new Map<string, any>();
    planMetas.forEach((p) => m.set(p.id, p));
    return m;
  }, [planMetas]);

  const hasDepartment = useMemo(
    () =>
      rows.some((r) =>
        Boolean(r.departmentName && r.departmentName.trim() !== '' && r.departmentName.trim() !== '—')
      ),
    [rows]
  );

  // تجميع على مستويين: الخطة ← المرجع ← الأهداف والمهام
  const planGroups: PlanGroup[] = useMemo(() => {
    const map = new Map<string, PlanGroup>();
    rows.forEach((r) => {
      const pKey = r.planId || 'unknown';
      let pg = map.get(pKey);
      if (!pg) {
        const meta = metaMap.get(pKey);
        const idx = map.size;
        const rawDept =
          r.departmentName && r.departmentName.trim() !== '' && r.departmentName.trim() !== '—'
            ? r.departmentName
            : '';
        pg = {
          planId: pKey,
          planName: meta?.name || r.planName || 'خطة تشغيلية',
          departmentName: rawDept,
          toolSlug: meta?.toolSlug || r.sourceRun?.toolSlug || null,
          sourceType: meta?.sourceType || 'plan',
          canEditContent: Boolean(meta?.canEditContent ?? r.canEdit),
          refGroups: [],
          goalCount: 0,
          taskCount: 0,
          avgProgress: 0,
          totalBudget: 0,
          accentColor: GROUP_ACCENTS[idx % GROUP_ACCENTS.length],
        };
        map.set(pKey, pg);
      }

      const rDetail = r.referenceDetail || r.sourceRun?.title || 'بدون مرجع';
      const rKey = `${pKey}::${r.referenceType || 'none'}::${r.sourceRun?.id || rDetail}`;
      let rg = pg.refGroups.find((x) => x.key === rKey);
      if (!rg) {
        rg = {
          key: rKey,
          referenceType: r.referenceType || null,
          referenceDetail: rDetail,
          rows: [],
        };
        pg.refGroups.push(rg);
      }
      rg.rows.push(r);
    });

    map.forEach((pg) => {
      const goalIds = new Set<string>();
      let progressSum = 0;
      let progressCount = 0;
      pg.refGroups.forEach((rg) => {
        rg.rows.forEach((r) => {
          if (r.goalId && !goalIds.has(r.goalId)) {
            goalIds.add(r.goalId);
            progressSum += Number(r.goalProgress || 0);
            progressCount += 1;
          }
          if (r.taskId) {
            pg.taskCount += 1;
            pg.totalBudget += Number(r.budget || 0);
          }
        });
      });
      pg.goalCount = goalIds.size || (pg.refGroups.length > 0 ? 1 : 0);
      pg.avgProgress = progressCount > 0 ? Math.round(progressSum / progressCount) : 0;
    });

    return Array.from(map.values());
  }, [rows, metaMap]);

  const isPlanCollapsed = (planId: string, idx: number) => {
    // عند البحث: الخطط المطابقة تُفتح تلقائيًا
    if (searchQuery.trim().length > 0) return false;
    if (collapsedPlans[planId] !== undefined) return collapsedPlans[planId];
    return idx > 0;
  };

  const togglePlan = (planId: string, idx: number) => {
    setCollapsedPlans((prev) => {
      const current = prev[planId] !== undefined ? prev[planId] : idx > 0;
      return { ...prev, [planId]: !current };
    });
  };

  const virtualItems: VirtualItem[] = useMemo(() => {
    const items: VirtualItem[] = [];
    planGroups.forEach((pg, idx) => {
      const collapsed = isPlanCollapsed(pg.planId, idx);
      const planHref =
        pg.sourceType === 'tool'
          ? `/dashboard/plans/${pg.planId}?source=tool`
          : `/dashboard/plans/${pg.planId}`;

      items.push({
        type: 'plan-header',
        key: `plan:${pg.planId}`,
        pg,
        collapsed,
      });

      if (!collapsed) {
        pg.refGroups.forEach((rg) => {
          items.push({
            type: 'ref-header',
            key: `ref:${rg.key}`,
            rg,
          });
          rg.rows.forEach((r) => {
            items.push({
              type: 'row',
              key: `row:${pg.planId}:${r.rowId}`,
              r,
              planHref,
              canEditPlan: pg.canEditContent,
            });
          });
        });
      }
    });
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planGroups, collapsedPlans, searchQuery]);

  const shouldVirtualize = virtualItems.length > VIRTUALIZE_THRESHOLD;
  const startIndex = shouldVirtualize
    ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
    : 0;
  const endIndex = shouldVirtualize
    ? Math.min(
        virtualItems.length,
        Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + OVERSCAN
      )
    : virtualItems.length;

  const visibleItems = virtualItems.slice(startIndex, endIndex);
  const topPadding = shouldVirtualize ? startIndex * ROW_HEIGHT : 0;
  const bottomPadding = shouldVirtualize
    ? Math.max(0, (virtualItems.length - endIndex) * ROW_HEIGHT)
    : 0;

  const colCount = hasDepartment ? 11 : 10;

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
          const goalRes = await api.post(`/swot-goals/${addTaskTarget.sourceRunId}`, {
            goalText: addTaskTarget.goalTitle,
          });
          realGoalId = goalRes.data?.data?.id || realGoalId;
        }
        for (const item of items) {
          await api.post(`/swot-tasks`, {
            swotAnalysisId: addTaskTarget.sourceRunId,
            customGoalId: realGoalId,
            title: item.title,
            assignee: item.assignee || undefined,
            follower: item.follower || undefined,
            priority: item.priority || 'normal',
            status: item.status || 'not_started',
            progress: Number(item.progress ?? 0),
            weight: item.weight !== undefined && item.weight !== null ? Number(item.weight) : undefined,
            cost: item.cost !== undefined && item.cost !== null ? Number(item.cost) : undefined,
            dueDate: item.dueDate || undefined,
          });
        }
      } else {
        for (const item of items) {
          const assigneeMember = modalMembers.find((m) => m.name === item.assignee);
          const followerMember = modalMembers.find((m) => m.name === item.follower);
          await api.post(`/plans/${addTaskTarget.planId}/tasks`, {
            goalId: realGoalId,
            title: item.title,
            assigneeMemberId: assigneeMember?.id || undefined,
            assigneeName: item.assignee || undefined,
            followerMemberId: followerMember?.id || undefined,
            followerName: item.follower || undefined,
            priority: item.priority || 'normal',
            status: item.status || 'not_started',
            progress: Number(item.progress ?? 0),
            weight: item.weight !== undefined && item.weight !== null ? Number(item.weight) : undefined,
            cost: item.cost !== undefined && item.cost !== null ? Number(item.cost) : undefined,
            dueDate: item.dueDate || undefined,
          });
        }
      }

      toast.success(items.length > 1 ? `تمت إضافة ${items.length} مهام بنجاح` : 'تمت إضافة المهمة بنجاح');
      queryClient.invalidateQueries({ queryKey: ['plans'] });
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
      <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex items-center gap-3">
        <AlertCircle size={20} className="shrink-0" />
        <span className="font-medium">حدث خطأ أثناء تحميل الجدول الشامل للخطط.</span>
      </div>
    );
  }

  const summary = sheet?.summary ?? {
    totalPlans: planGroups.length,
    totalGoals: sheet?.totals?.goals ?? 0,
    totalTasks: rows.filter((r) => Boolean(r.taskId)).length,
    overdueTasks: rows.filter((r) => r.status === 'overdue').length,
    avgProgress: 0,
    totalBudget: sheet?.totals?.budget ?? 0,
  };

  if (rows.length === 0) {
    return (
      <div className="bg-white rounded-3xl border border-gray-100 p-12 text-center flex flex-col items-center justify-center">
        <Briefcase size={32} className="text-gray-300 mb-3" />
        <h3 className="text-lg font-bold text-gray-900 mb-1">
          {hasActiveFilters ? 'لا توجد صفوف مطابقة للفلاتر' : 'لا توجد خطط لعرضها'}
        </h3>
        <p className="text-gray-500 text-sm mb-4">
          {hasActiveFilters ? 'جرّب تغيير البحث أو إزالة بعض الفلاتر.' : 'ستظهر هنا جميع الخطط التشغيلية وأهدافها ومهامها.'}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
          >
            مسح الفلاتر
          </button>
        )}
      </div>
    );
  }

  const summaryCards = [
    { label: 'إجمالي الخطط', value: formatLatin(summary.totalPlans), icon: Briefcase, cls: 'text-emerald-600 bg-emerald-50' },
    { label: 'الأهداف', value: formatLatin(summary.totalGoals), icon: Target, cls: 'text-sky-600 bg-sky-50' },
    { label: 'المهام', value: formatLatin(summary.totalTasks), icon: CheckSquare, cls: 'text-indigo-600 bg-indigo-50' },
    { label: 'المتأخرة', value: formatLatin(summary.overdueTasks), icon: Clock, cls: 'text-rose-600 bg-rose-50' },
    { label: 'متوسط الإنجاز', value: `${formatLatin(summary.avgProgress)}%`, icon: TrendingUp, cls: 'text-amber-600 bg-amber-50' },
    { label: 'إجمالي الموازنة', value: formatLatin(summary.totalBudget), icon: Wallet, cls: 'text-teal-600 bg-teal-50' },
  ];

  const th =
    'bg-emerald-800 text-white font-bold text-xs px-3 py-2.5 border border-emerald-900/40 whitespace-nowrap sticky top-0 z-10 text-center';
  const td = 'border border-gray-200 px-3 py-2 text-xs text-gray-800 align-middle text-center';

  return (
    <div dir="rtl" className="space-y-4 pb-12">
      {/* بطاقات الملخص أعلى الجدول */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {summaryCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-white rounded-2xl border border-gray-100 p-3.5 shadow-xs flex items-center gap-3"
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${c.cls}`}>
                <Icon size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-gray-500 font-medium truncate">{c.label}</p>
                <p className="text-base font-bold text-gray-900">{c.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* الجدول الشامل المجمّع */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const target = e.currentTarget;
          setScrollTop(target.scrollTop);
          setViewportHeight(target.clientHeight);
        }}
        className="overflow-auto max-h-[68vh] rounded-xl border border-gray-300 bg-white shadow-sm"
      >
        <table className="w-full border-collapse min-w-[1100px]">
          <thead>
            <tr>
              <th className={`${th} min-w-[160px]`}>الخطة</th>
              {hasDepartment && <th className={`${th} min-w-[115px]`}>الإدارة / القسم</th>}
              <th className={`${th} min-w-[220px]`}>الهدف</th>
              <th className={`${th} min-w-[175px]`}>المهمة</th>
              <th className={`${th} min-w-[80px]`}>وزنها النسبي</th>
              <th className={`${th} min-w-[110px]`}>المسؤول</th>
              <th className={`${th} min-w-[110px]`}>المعني بالمتابعة</th>
              <th className={`${th} min-w-[85px]`}>الأهمية</th>
              <th className={`${th} min-w-[95px]`}>الحالة</th>
              <th className={`${th} min-w-[90px]`}>نسبة الإنجاز</th>
              <th className={`${th} min-w-[95px]`}>الموازنة</th>
            </tr>
          </thead>

          <tbody>
            {topPadding > 0 && (
              <tr aria-hidden="true">
                <td colSpan={colCount} style={{ height: `${topPadding}px`, padding: 0, border: 0 }} />
              </tr>
            )}

            {visibleItems.map((item) => {
              if (item.type === 'plan-header') {
                const { pg, collapsed } = item;
                const planHref =
                  pg.sourceType === 'tool'
                    ? `/dashboard/plans/${pg.planId}?source=tool`
                    : `/dashboard/plans/${pg.planId}`;
                const idx = planGroups.findIndex((x) => x.planId === pg.planId);

                return (
                  <tr
                    key={item.key}
                    onClick={() => togglePlan(pg.planId, idx)}
                    className="bg-slate-50 hover:bg-slate-100/80 border-b border-gray-300 cursor-pointer select-none transition-colors"
                  >
                    <td
                      colSpan={colCount}
                      className="px-4 py-2.5 text-right"
                      style={{ borderRight: `4px solid ${pg.accentColor}` }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <ChevronDown
                            size={16}
                            className={`text-slate-500 transition-transform duration-150 ${
                              collapsed ? 'rotate-90' : ''
                            }`}
                          />
                          <Link
                            href={planHref}
                            onClick={(e) => e.stopPropagation()}
                            className="font-bold text-sm text-gray-900 hover:text-emerald-700 hover:underline transition-colors"
                          >
                            {pg.planName}
                          </Link>
                          {pg.toolSlug && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {TOOL_LABEL[pg.toolSlug] || pg.toolSlug}
                            </span>
                          )}
                          {pg.departmentName && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-white text-gray-600 border border-gray-200">
                              {pg.departmentName}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-600 font-medium">
                            {formatLatin(pg.goalCount)} هدف
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-600 font-medium">
                            {formatLatin(pg.taskCount)} مهمة
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-gray-700 font-semibold">
                            متوسط الإنجاز: {formatLatin(pg.avgProgress)}%
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                            الموازنة: {formatLatin(pg.totalBudget)}
                          </span>
                          <Link
                            href={planHref}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50 font-semibold transition-colors"
                          >
                            <span>فتح الخطة</span>
                            <ExternalLink size={11} />
                          </Link>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              }

              if (item.type === 'ref-header') {
                const { rg } = item;
                const ref = rg.referenceType ? REF_LABEL[rg.referenceType] : null;
                return (
                  <tr key={item.key} className="bg-emerald-50/40 border-b border-gray-200">
                    <td colSpan={colCount} className="px-6 py-1.5 text-right">
                      <div className="flex items-center gap-2 text-xs">
                        {ref ? (
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${ref.cls}`}>
                            {ref.text}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded border text-[10px] font-semibold bg-gray-100 text-gray-600 border-gray-200">
                            المرجع
                          </span>
                        )}
                        <span className="font-semibold text-gray-700 truncate max-w-xl">
                          {rg.referenceDetail}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              }

              const { r, planHref, canEditPlan } = item;
              const bg = GROUP_BG[r.groupIndex % GROUP_BG.length];
              const imp = r.importance ? IMP_LABEL[r.importance] : null;
              const st = r.status ? ST_LABEL[r.status] : null;

              return (
                <tr key={item.key} style={{ backgroundColor: bg }} className="hover:brightness-98 transition-all">
                  <td className={`${td} text-right font-semibold`}>
                    <Link href={planHref} className="text-emerald-800 hover:underline">
                      {r.planName || '—'}
                    </Link>
                  </td>
                  {hasDepartment && (
                    <td className={td}>
                      {r.departmentName && r.departmentName.trim() !== '' ? r.departmentName : '—'}
                    </td>
                  )}
                  <td className={`${td} text-right font-semibold text-gray-900`}>
                    {r.goalTitle || '—'}
                  </td>
                  <td className={`${td} text-right`}>
                    {r.taskId ? (
                      <span>{r.meansTitle || '—'}</span>
                    ) : canEditPlan && r.goalId ? (
                      <button
                        type="button"
                        onClick={() => handleOpenAddTask(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/90 border border-emerald-300 text-emerald-700 hover:bg-emerald-600 hover:text-white text-[11px] font-semibold transition-colors"
                      >
                        <Plus size={12} /> إضافة مهام
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={td}>
                    {r.weight !== null && r.weight !== undefined ? `${formatLatin(r.weight)}%` : '—'}
                  </td>
                  <td className={td}>{r.assigneeName || '—'}</td>
                  <td className={td}>{r.followerName || '—'}</td>
                  <td className={td}>
                    {imp ? (
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${imp.cls}`}>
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
                  <td className={`${td} font-semibold`}>
                    {r.budget !== null && r.budget !== undefined ? formatLatin(r.budget) : '—'}
                  </td>
                </tr>
              );
            })}

            {bottomPadding > 0 && (
              <tr aria-hidden="true">
                <td colSpan={colCount} style={{ height: `${bottomPadding}px`, padding: 0, border: 0 }} />
              </tr>
            )}
          </tbody>

          <tfoot>
            <tr className="bg-emerald-100 font-bold text-emerald-950 border-t-2 border-emerald-300">
              <td colSpan={colCount - 1} className="px-4 py-3 text-sm text-center">
                مجموع الموازنة
              </td>
              <td className="px-3 py-3 text-sm text-center">
                {formatLatin(summary.totalBudget)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* تحميل المزيد من الخطط */}
      {sheet?.pagination?.hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={isFetchingMore}
            onClick={onLoadMore}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50 text-xs sm:text-sm font-semibold transition-colors shadow-xs disabled:opacity-60"
          >
            {isFetchingMore && <Loader2 size={15} className="animate-spin" />}
            <span>
              تحميل المزيد ({formatLatin(sheet.plans?.length ?? 0)} من {formatLatin(sheet.pagination.totalPlans)} خطة)
            </span>
          </button>
        </div>
      )}

      {/* نافذة إضافة مهمة للأهداف الفارغة */}
      {addTaskTarget && (
        <TaskModal
          open={true}
          onClose={() => {
            if (!savingTask) setAddTaskTarget(null);
          }}
          onSave={handleSaveTask}
          initialData={null}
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
