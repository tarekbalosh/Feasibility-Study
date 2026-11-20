import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Download, Loader2, Building2, User, CheckCircle2, AlertCircle, Plus, ChevronDown } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getToolStartPath } from '@/config/tools.registry';
import { usePlanSheet } from '@/hooks/usePlans';
import { useOrgMembers } from '@/hooks/useOrg';
import api from '@/lib/axios';
import * as planService from '@/services/plan.service';
import { FilterBar, FilterItemConfig, FilterValues, DateRangeValue } from '@/components/ui/filters';
import { TaskModal, TaskFormData } from '@/components/tools/swot/tasks/TaskModal';

// ——————————————————————————————————————————————
// PlanSheet — «الجدول الشامل» للخطة بنمط ملف Excel (RTL)
//  الصفوف تأتي مفلترة بالصلاحيات من الخادم؛ هذا المكوّن يعرض ويحفظ فقط.
// ——————————————————————————————————————————————

interface Member { id: string; name: string }

const GROUP_BG = ['#f3f9d2', '#dff3e4', '#dbeefb', '#fde9d6', '#eee1f7', '#fce6e6'];
const GROUP_ACCENTS = ['#059669', '#0284c7', '#d97706', '#7c3aed', '#db2777', '#0d9488'];
const INITIAL_GROUP_LIMIT = 12;

interface RefGroup {
  key: string;
  planKey: string;
  planLabel: string;
  planDept: string;
  referenceType: string | null;
  referenceDetail: string;
  sourceRun: { id: string; title: string; toolSlug: string } | null;
  accentColor: string;
  rows: any[];
  goalCount: number;
  taskCount: number;
  avgProgress: number;
  totalBudget: number;
}

interface PlanGroup {
  key: string;
  planLabel: string;
  planDept: string;
  refGroups: RefGroup[];
  goalCount: number;
  taskCount: number;
  avgProgress: number;
  totalBudget: number;
}

const REF: Record<string, { label: string; cls: string }> = {
  kpi: { label: 'KPIs', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  swot: { label: 'SWOT', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  need: { label: 'الاحتياج', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
};

const STATUS: Record<string, { label: string; cls: string; payload: string }> = {
  completed: { label: 'أنجزت', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', payload: 'done' },
  overdue: { label: 'متأخرة', cls: 'bg-red-100 text-red-700 border-red-200', payload: 'in_progress' },
  in_progress: { label: 'قيد الإنجاز', cls: 'bg-blue-100 text-blue-800 border-blue-200', payload: 'in_progress' },
  not_started: { label: 'لم تبدأ', cls: 'bg-gray-100 text-gray-700 border-gray-200', payload: 'todo' },
};

const IMPORTANCE: Record<string, { label: string; cls: string; payload: string }> = {
  normal: { label: 'عادية', cls: 'bg-green-50 text-green-700 border-green-200', payload: 'low' },
  medium: { label: 'متوسطة', cls: 'bg-orange-50 text-orange-700 border-orange-200', payload: 'medium' },
  high: { label: 'عالية', cls: 'bg-red-50 text-red-700 border-red-200', payload: 'high' },
};

import { formatDate, formatNumber } from '@/utils/formatters';

const num = (n: number) => formatNumber(Math.round(n || 0));

const Badge = ({ cls, children }: { cls: string; children: React.ReactNode }) => (
  <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-semibold border ${cls}`}>{children}</span>
);

export default function PlanSheet({ planId, members: membersProp = [], planName, departmentName, toolRunsCount, sourceRunId }: { planId: string | null; members?: Member[]; planName?: string; departmentName?: string; toolRunsCount?: number; sourceRunId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [savingTask, setSavingTask] = useState(false);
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

  // Read initial values from router query
  const [search, setSearch] = useState(() => (typeof router.query.search === 'string' ? router.query.search : typeof router.query.q === 'string' ? router.query.q : ''));
  const [q, setQ] = useState(search);
  const [departmentId, setDepartmentId] = useState(() => (typeof router.query.departmentId === 'string' ? router.query.departmentId : ''));
  const [assignee, setAssignee] = useState(() => (typeof router.query.assignee === 'string' ? router.query.assignee : ''));
  const [status, setStatus] = useState(() => (typeof router.query.status === 'string' ? router.query.status : ''));
  const [importance, setImportance] = useState(() => (typeof router.query.importance === 'string' ? router.query.importance : ''));
  const [dateRange, setDateRange] = useState<DateRangeValue>(() => ({
    from: typeof router.query.start === 'string' ? router.query.start : undefined,
    to: typeof router.query.end === 'string' ? router.query.end : undefined,
  }));

  useEffect(() => {
    if (!router.isReady) return;
    const urlStart = typeof router.query.start === 'string' ? router.query.start : undefined;
    const urlEnd = typeof router.query.end === 'string' ? router.query.end : undefined;
    if (urlStart || urlEnd) {
      setDateRange((prev) =>
        prev.from === urlStart && prev.to === urlEnd ? prev : { from: urlStart, to: urlEnd }
      );
    }
  }, [router.isReady, router.query.start, router.query.end]);

  const [exporting, setExporting] = useState(false);
  const allMode = planId === null;

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Sync filters to URL query params
  useEffect(() => {
    if (!router.isReady) return;
    const nextQuery: Record<string, any> = { ...router.query };

    if (q) nextQuery.search = q;
    else delete nextQuery.search;

    if (departmentId) nextQuery.departmentId = departmentId;
    else delete nextQuery.departmentId;

    if (assignee) nextQuery.assignee = assignee;
    else delete nextQuery.assignee;

    if (status) nextQuery.status = status;
    else delete nextQuery.status;

    if (importance) nextQuery.importance = importance;
    else delete nextQuery.importance;

    if (dateRange.from) nextQuery.start = dateRange.from;
    else delete nextQuery.start;

    if (dateRange.to) nextQuery.end = dateRange.to;
    else delete nextQuery.end;

    delete nextQuery.q; // normalize to 'search'

    router.push({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
  }, [q, departmentId, assignee, status, importance, dateRange.from, dateRange.to]);

  const filters = useMemo(
    () => ({
      q: q || undefined,
      departmentId: departmentId || undefined,
      assignee: assignee || undefined,
      status: status || undefined,
      importance: importance || undefined,
      start: dateRange.from || undefined,
      end: dateRange.to || undefined,
    }),
    [q, departmentId, assignee, status, importance, dateRange.from, dateRange.to]
  );

  const { data: sheet, isLoading, isError } = usePlanSheet(planId, filters);
  const rawRows: any[] = sheet?.rows ?? [];
  const rows: any[] = useMemo(() => {
    if (!sourceRunId) return rawRows;
    return rawRows.filter((r) => r.sourceRun?.id === sourceRunId);
  }, [rawRows, sourceRunId]);
  const totalBudget = useMemo(() => {
    if (!sourceRunId) return sheet?.totals?.budget ?? 0;
    return rows.reduce((sum, r) => sum + (r.taskId ? Number(r.budget || 0) : 0), 0);
  }, [sourceRunId, sheet?.totals?.budget, rows]);

  const members: Member[] = useMemo(() => {
    if (!allMode) return membersProp;
    const m = new Map<string, Member>();
    (sheet?.plans ?? []).forEach((p: any) => p.members?.forEach((x: Member) => m.set(x.id, x)));
    return Array.from(m.values());
  }, [allMode, sheet, membersProp]);

  const canEditPlan = Boolean(sheet?.access?.canEditContent || sheet?.access?.canManage);
  const { data: orgMembersData } = useOrgMembers(canEditPlan);
  const modalMembers = useMemo(() => {
    const list = Array.isArray(orgMembersData) ? orgMembersData : [];
    if (list.length > 0) {
      return list.map((m: any) => ({
        id: m.id,
        name: m.name || m.user?.name || m.email || 'عضو',
        email: m.email || m.user?.email || '',
        role: m.role,
      }));
    }
    return members.map((m) => ({ id: m.id, name: m.name, email: '' }));
  }, [orgMembersData, members]);

  const handleOpenAddTask = (row: any) => {
    if (!row?.goalId) return;
    const uniqueGoalIds: string[] = [];
    rows.forEach((x) => {
      if (x.goalId && !uniqueGoalIds.includes(x.goalId)) uniqueGoalIds.push(x.goalId);
    });
    const goalIndex = Math.max(1, uniqueGoalIds.indexOf(row.goalId) + 1);
    const goalRows = rows.filter((x) => x.goalId === row.goalId);
    const currentWeightSum = goalRows.reduce((sum, x) => sum + (x.taskId ? Number(x.weight || 0) : 0), 0);
    const taskCount = goalRows.filter((x) => Boolean(x.taskId)).length;
    const isSwotRunGoal = Boolean(
      row.sourceRun?.id && row.sourceRun?.toolSlug === 'swot' && sheet?.plan?.id === row.sourceRun?.id
    );
    setAddTaskTarget({
      goalId: row.goalId,
      goalTitle: row.goalTitle || 'هدف تشغيلي',
      goalIndex,
      currentWeightSum,
      taskCount,
      planId: row.planId || planId || '',
      sourceRunId: row.sourceRun?.id,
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
          realGoalId = goalRes.data?.goal?.id || goalRes.data?.data?.goal?.id || realGoalId;
        }
        for (const item of items) {
          await api.post(
            `/swot-tasks/${realGoalId}`,
            { ...item, goalIndex: addTaskTarget.goalIndex },
            { skipToast: true } as any
          );
        }
      } else {
        const targetPlanId = addTaskTarget.planId;
        if (!targetPlanId) throw new Error('معرّف الخطة غير متوفر');
        for (const item of items) {
          const assigneeMember = modalMembers.find(
            (m) => m.name === item.assignee || (m.email && m.email === item.assignee)
          );
          const followerMember = modalMembers.find(
            (m) => m.name === item.follower || (m.email && m.email === item.follower)
          );
          const mappedPriority = item.priority === 'normal' ? 'low' : item.priority;
          const mappedStatus = item.status ? (STATUS[item.status]?.payload ?? 'todo') : 'todo';
          await planService.createTask(targetPlanId, {
            title: item.title,
            dueDate: item.dueDate || undefined,
            priority: mappedPriority,
            status: mappedStatus,
            weight: item.weight,
            cost: item.cost,
            assigneeMemberId: assigneeMember?.id,
            followerMemberId: followerMember?.id,
            followerName: item.follower || undefined,
            goalId: realGoalId,
          });
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['plan-sheet'] }),
        queryClient.invalidateQueries({ queryKey: ['plans'] }),
        queryClient.invalidateQueries({ queryKey: ['plan'] }),
        queryClient.invalidateQueries({ queryKey: ['orgOverview'] }),
        queryClient.invalidateQueries({ queryKey: ['org-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['tool-runs'] }),
      ]);

      toast.success('تمت إضافة المهام بنجاح');

      if (!addAnother) {
        setAddTaskTarget(null);
      } else {
        const addedWeight = items.reduce((s, x) => s + Number(x.weight || 0), 0);
        setAddTaskTarget((prev) =>
          prev
            ? {
                ...prev,
                goalId: realGoalId,
                currentWeightSum: prev.currentWeightSum + addedWeight,
                taskCount: prev.taskCount + items.length,
              }
            : null
        );
      }
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'تعذر إضافة المهمة';
      toast.error(message);
    } finally {
      setSavingTask(false);
    }
  };

  const departmentOptions: { id: string; name: string }[] = useMemo(() => {
    const isRealDept = (name?: string | null) =>
      Boolean(name && name.trim() !== '' && name.trim() !== '—');
    if (!allMode) {
      return sheet?.plan?.department && isRealDept(sheet.plan.department.name)
        ? [sheet.plan.department]
        : [];
    }
    const m = new Map<string, string>();
    rows.forEach((r) => {
      if (r.departmentId && isRealDept(r.departmentName)) {
        m.set(r.departmentId, r.departmentName);
      }
    });
    return Array.from(m, ([id, name]) => ({ id, name }));
  }, [allMode, sheet, rows]);

  const exportXlsx = async () => {
    setExporting(true);
    try {
      const blob = await planService.exportPlanSheet(planId, filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plan-${planId ?? 'all'}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('تم تصدير الملف');
    } catch {
      toast.error('تعذّر تصدير الملف');
    } finally {
      setExporting(false);
    }
  };

  const th = 'sticky top-0 z-20 bg-emerald-700 text-white text-[11px] font-bold px-3 py-2.5 text-right border border-emerald-800/40 whitespace-nowrap';
  const td = 'border border-gray-300/70 px-3 py-2 text-right align-middle text-[11px] leading-snug';

  const filterConfigs: FilterItemConfig[] = useMemo(() => {
    const list: FilterItemConfig[] = [];

    if (allMode && departmentOptions.length > 0) {
      list.push({
        key: 'departmentId',
        label: 'القسم',
        type: 'select',
        icon: Building2,
        isAllOptionLabel: 'كل الأقسام',
        options: departmentOptions.map((d) => ({ value: d.id, label: d.name })),
        searchThreshold: 5,
      });
    }

    list.push({
      key: 'assignee',
      label: 'المسؤول',
      type: 'select',
      icon: User,
      isAllOptionLabel: 'كل المسؤولين',
      options: members.map((m) => ({
        value: m.id,
        label: m.name,
        initials: m.name.trim().slice(0, 2),
      })),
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
  }, [allMode, departmentOptions, members]);

  const currentFilterValues: FilterValues = useMemo(
    () => ({ departmentId, assignee, status, importance, dateRange }),
    [departmentId, assignee, status, importance, dateRange]
  );

  const handleFilterChange = (key: string, val: any) => {
    if (key === 'departmentId') setDepartmentId(val || '');
    else if (key === 'assignee') setAssignee(val || '');
    else if (key === 'status') setStatus(val || '');
    else if (key === 'importance') setImportance(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleClearAll = () => {
    setSearch('');
    setQ('');
    setDepartmentId('');
    setAssignee('');
    setStatus('');
    setImportance('');
    setDateRange({});
  };

  const hasFilters = Boolean(q || departmentId || assignee || status || importance || dateRange.from || dateRange.to);

  const hasDepartment = useMemo(
    () =>
      rows.some((r) =>
        Boolean(r.departmentName && r.departmentName.trim() !== '' && r.departmentName.trim() !== '—')
      ),
    [rows]
  );

  const columnHeaders: { label: string; minWidth: string }[] = useMemo(
    () => [
      ...(hasDepartment ? [{ label: 'الإدارة / القسم', minWidth: 'min-w-[110px]' }] : []),
      { label: 'الهدف', minWidth: 'min-w-[230px]' },
      { label: 'المهمة', minWidth: 'min-w-[175px]' },
      { label: 'وزنها النسبي', minWidth: 'min-w-[80px]' },
      { label: 'المسؤول', minWidth: 'min-w-[110px]' },
      { label: 'المعني بالمتابعة', minWidth: 'min-w-[110px]' },
      { label: 'الأهمية', minWidth: 'min-w-[85px]' },
      { label: 'الحالة', minWidth: 'min-w-[95px]' },
      { label: 'نسبة الإنجاز', minWidth: 'min-w-[85px]' },
      { label: 'نسبة إنجاز الهدف', minWidth: 'min-w-[105px]' },
      { label: 'الموازنة', minWidth: 'min-w-[95px]' },
    ],
    [hasDepartment]
  );

  // تجميع الصفوف: الخطة (في عرض جميع الخطط) ← المرجع ← الهدف ← المهام
  const refGroups: RefGroup[] = useMemo(() => {
    const map = new Map<string, RefGroup>();
    rows.forEach((r) => {
      const pKey = allMode ? (r.planId || 'plan-unknown') : (planId || 'single');
      const pLabel = r.planName || planName || 'خطة تشغيلية';
      const pDept = r.departmentName && r.departmentName.trim() !== '' && r.departmentName.trim() !== '—' ? r.departmentName : '';
      const rDetail = r.referenceDetail || r.sourceRun?.title || 'بدون مرجع';
      const rKey = `${pKey}::${r.referenceType || 'none'}::${r.sourceRun?.id || rDetail}`;
      let g = map.get(rKey);
      if (!g) {
        const idx = map.size;
        g = {
          key: rKey,
          planKey: pKey,
          planLabel: pLabel,
          planDept: pDept,
          referenceType: r.referenceType || null,
          referenceDetail: rDetail,
          sourceRun: r.sourceRun || null,
          accentColor: GROUP_ACCENTS[idx % GROUP_ACCENTS.length],
          rows: [],
          goalCount: 0,
          taskCount: 0,
          avgProgress: 0,
          totalBudget: 0,
        };
        map.set(rKey, g);
      }
      g.rows.push(r);
    });

    map.forEach((g) => {
      const goalIds = new Set<string>();
      const progressGoalIds = new Set<string>();
      let progressSum = 0;
      let progressCount = 0;
      g.rows.forEach((r) => {
        if (r.goalId && !goalIds.has(r.goalId)) {
          goalIds.add(r.goalId);
        }
        if (r.taskId) {
          g.taskCount += 1;
          g.totalBudget += Number(r.budget || 0);
          if (r.goalId && !progressGoalIds.has(r.goalId)) {
            progressGoalIds.add(r.goalId);
            progressSum += Number(r.goalProgress || 0);
            progressCount += 1;
          }
        }
      });
      g.goalCount = goalIds.size || (g.rows.length > 0 ? 1 : 0);
      g.avgProgress = progressCount > 0 ? Math.round(progressSum / progressCount) : 0;
    });

    return Array.from(map.values());
  }, [rows, allMode, planId, planName]);

  const planGroups: PlanGroup[] = useMemo(() => {
    const map = new Map<string, PlanGroup>();
    refGroups.forEach((rg) => {
      let pg = map.get(rg.planKey);
      if (!pg) {
        pg = {
          key: rg.planKey,
          planLabel: rg.planLabel,
          planDept: rg.planDept,
          refGroups: [],
          goalCount: 0,
          taskCount: 0,
          avgProgress: 0,
          totalBudget: 0,
        };
        map.set(rg.planKey, pg);
      }
      pg.refGroups.push(rg);
      pg.goalCount += rg.goalCount;
      pg.taskCount += rg.taskCount;
      pg.totalBudget += rg.totalBudget;
    });
    map.forEach((pg) => {
      const activeRefs = pg.refGroups.filter((r) => r.taskCount > 0);
      const totalGoals = activeRefs.reduce((s, r) => s + r.goalCount, 0);
      const weightedProg = activeRefs.reduce((s, r) => s + r.avgProgress * r.goalCount, 0);
      pg.avgProgress = totalGoals > 0 ? Math.round(weightedProg / totalGoals) : 0;
    });
    return Array.from(map.values());
  }, [refGroups]);

  const collapseStorageKey = `plan-sheet-collapse:${planId ?? 'all'}`;
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const [collapseReady, setCollapseReady] = useState(false);
  const [visibleGroupLimit, setVisibleGroupLimit] = useState(INITIAL_GROUP_LIMIT);

  useEffect(() => {
    setVisibleGroupLimit(INITIAL_GROUP_LIMIT);
    setCollapseReady(false);
  }, [planId]);

  useEffect(() => {
    if (collapseReady || refGroups.length === 0) return;
    let initial: Record<string, boolean> | null = null;
    try {
      const raw = window.localStorage.getItem(collapseStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') initial = parsed;
      }
    } catch {
      // تجاهل أخطاء localStorage
    }
    if (!initial) {
      initial = {};
      if (refGroups.length > 3) {
        refGroups.forEach((g, idx) => {
          if (idx > 0) initial![g.key] = true;
        });
      }
      if (allMode && planGroups.length > 3) {
        planGroups.forEach((pg, idx) => {
          if (idx > 0) initial![`plan:${pg.key}`] = true;
        });
      }
    }
    setCollapsedMap(initial);
    setCollapseReady(true);
  }, [collapseReady, refGroups, planGroups, allMode, collapseStorageKey]);

  const updateCollapsed = (updater: (prev: Record<string, boolean>) => Record<string, boolean>) => {
    setCollapsedMap((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(collapseStorageKey, JSON.stringify(next));
      } catch {
        // تجاهل أخطاء localStorage
      }
      return next;
    });
  };

  const toggleGroup = (key: string) => {
    updateCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isGroupCollapsed = (key: string) => {
    if (hasFilters) return false;
    return Boolean(collapsedMap[key]);
  };

  return (
    <div dir="rtl">
      {/* شريط الفلاتر الموحد: إضافة + بحث + فلاتر + تصدير */}
      <FilterBar
        filters={filterConfigs}
        values={currentFilterValues}
        onChange={handleFilterChange}
        onClearAll={handleClearAll}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="ابحث في الجدول..."
        totalResults={rows.length}
        resultsLabel="صف"
        isLoading={isLoading}
        extraActions={
          <div className="flex items-center gap-2">
            <button
              id="sheet-export"
              onClick={exportXlsx}
              disabled={exporting || rows.length === 0}
              className="inline-flex items-center gap-2 border border-emerald-600 text-emerald-700 px-4 h-10 rounded-xl text-xs sm:text-sm font-semibold hover:bg-emerald-50 disabled:opacity-50 transition-all shrink-0"
            >
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} تصدير إلى Excel
            </button>
          </div>
        }
      />

      {sheet?.scope === 'assigned' && (
        <p className="mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          تعرض هذه الصفحة المهام الموكلة إليك فقط (مسؤول أو معني بالمتابعة)، والمجاميع محسوبة عليها.
        </p>
      )}

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="animate-spin text-emerald-500" size={32} /></div>
      ) : isError ? (
        <div className="text-center py-12 text-red-600 font-medium">تعذّر تحميل الجدول.</div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <h3 className="text-lg font-bold text-gray-900 mb-2">{hasFilters ? 'لا توجد صفوف مطابقة' : 'لا توجد صفوف لعرضها'}</h3>
          <p className="text-gray-500 text-sm">{hasFilters ? 'جرّب تغيير البحث أو الفلاتر.' : 'ستظهر هنا الأهداف والمهام المصرّح لك برؤيتها.'}</p>
        </div>
      ) : (
        <>
          <div className="overflow-auto max-h-[72vh] rounded-xl border border-gray-300 bg-white shadow-sm">
            <table id="plan-sheet-table" className="w-full border-collapse min-w-[1050px]">
              <thead>
                <tr>
                  {columnHeaders.map((col) => (
                    <th key={col.label} className={`${th} ${col.minWidth}`}>{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const renderRefGroup = (rg: RefGroup, indentedUnderPlan: boolean) => {
                    const collapsed = isGroupCollapsed(rg.key);
                    const ref = rg.referenceType ? REF[rg.referenceType] : null;
                    const openHref = rg.sourceRun ? `${getToolStartPath(rg.sourceRun.toolSlug)}?run=${rg.sourceRun.id}` : null;

                    return (
                      <React.Fragment key={rg.key}>
                        <tr
                          onClick={() => toggleGroup(rg.key)}
                          className="cursor-pointer select-none bg-slate-50 hover:bg-slate-100/90 transition-colors border-t-2 border-t-gray-300"
                        >
                          <td
                            colSpan={columnHeaders.length}
                            style={{ borderInlineStart: `4px solid ${rg.accentColor}` }}
                            className={`sticky top-[37px] z-10 bg-slate-50/95 backdrop-blur-sm border-b border-gray-300 px-3 py-2 text-right ${indentedUnderPlan ? 'ps-6' : ''}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <ChevronDown
                                  size={15}
                                  className={`text-gray-500 transition-transform duration-200 ${collapsed ? 'rotate-90' : ''}`}
                                />
                                {ref && <Badge cls={ref.cls}>{ref.label}</Badge>}
                                {openHref ? (
                                  <Link
                                    href={openHref}
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs hover:underline"
                                    title={`فتح تحليل: ${rg.sourceRun?.title || rg.referenceDetail}`}
                                  >
                                    {rg.referenceDetail} <ExternalLink size={12} />
                                  </Link>
                                ) : (
                                  <span className="font-bold text-xs text-gray-800">{rg.referenceDetail}</span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-gray-600">
                                <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200">{formatNumber(rg.goalCount)} هدف</span>
                                <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200">{formatNumber(rg.taskCount)} مهمة</span>
                                <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200">متوسط الإنجاز: {formatNumber(rg.avgProgress)}%</span>
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">الموازنة: {num(rg.totalBudget)}</span>
                              </div>
                            </div>
                          </td>
                        </tr>

                        {!collapsed &&
                          rg.rows.map((r) => {
                            const bg = { backgroundColor: GROUP_BG[r.groupIndex % GROUP_BG.length] };
                            const span = r.isGroupStart ? { rowSpan: r.groupSize } : null;
                            const gs = r.isGroupStart ? 'border-t border-t-gray-300' : '';
                            const stripeStyle = { ...bg, borderInlineStart: `4px solid ${rg.accentColor}` };
                            const indentCls = indentedUnderPlan ? 'ps-5' : 'ps-3';

                            return (
                              <tr key={r.rowId} style={bg} className={gs}>
                                {hasDepartment && span && (
                                  <td {...span} style={stripeStyle} className={`${td} ${indentCls} font-semibold`}>
                                    <div>{r.departmentName && r.departmentName.trim() !== '' ? r.departmentName : '—'}</div>
                                  </td>
                                )}
                                {span && (
                                  <td
                                    {...span}
                                    style={!hasDepartment ? stripeStyle : bg}
                                    className={`${td} ${!hasDepartment ? indentCls : ''} font-semibold text-right leading-snug`}
                                  >
                                    <div className="flex items-start justify-between gap-1.5">
                                      <span>{r.goalTitle ?? '—'}</span>
                                      {canEditPlan && r.goalId && r.meansTitle && (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenAddTask(r)}
                                          title="إضافة مهام لهذا الهدف"
                                          className="print:hidden shrink-0 inline-flex items-center justify-center w-5 h-5 rounded border border-emerald-300/80 bg-white/80 text-emerald-700 hover:bg-emerald-50 hover:border-emerald-400 transition-colors"
                                        >
                                          <Plus size={12} />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                )}
                                <td
                                  style={!span ? stripeStyle : undefined}
                                  className={`${td} ${!span ? indentCls : ''} text-right leading-snug`}
                                  title={r.dueDate ? `الاستحقاق: ${formatDate(r.dueDate)}` : undefined}
                                >
                                  {r.meansTitle ? (
                                    r.meansTitle
                                  ) : (
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-gray-400 text-xs">— بلا مهام —</span>
                                      {canEditPlan && r.goalId && (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenAddTask(r)}
                                          title="إضافة مهام لهذا الهدف"
                                          aria-label="إضافة مهام لهذا الهدف"
                                          className="print:hidden shrink-0 inline-flex items-center justify-center w-6 h-6 rounded border border-emerald-300 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/80 transition-colors"
                                        >
                                          <Plus size={13} />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className={td}>{r.taskId ? (r.weight === null || r.weight === undefined ? '—' : `${formatNumber(r.weight)}%`) : ''}</td>
                                <td className={td}>{r.assigneeName || '—'}</td>
                                <td className={td}>{r.followerName || '—'}</td>
                                <td className={td}>
                                  {r.importance && IMPORTANCE[r.importance] ? (
                                    <Badge cls={IMPORTANCE[r.importance].cls}>{IMPORTANCE[r.importance].label}</Badge>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className={td}>
                                  {r.status && STATUS[r.status] ? (
                                    <Badge cls={STATUS[r.status].cls}>{STATUS[r.status].label}</Badge>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className={td}>
                                  {r.progress !== null && r.progress !== undefined ? `${formatNumber(r.progress)}%` : '—'}
                                </td>
                                {span && (
                                  <td {...span} style={bg} className={`${td} font-bold`}>
                                    <div className="flex flex-col items-center gap-0.5">
                                      <span>{formatNumber(r.goalProgress)}%</span>
                                      <span className="w-12 h-1 rounded-full bg-white/70 overflow-hidden">
                                        <span className="block h-full bg-emerald-500" style={{ width: `${r.goalProgress}%` }} />
                                      </span>
                                    </div>
                                  </td>
                                )}
                                <td className={`${td} font-semibold`}>
                                  {r.taskId ? (r.budget === null || r.budget === undefined ? '—' : num(r.budget)) : ''}
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  };

                  if (allMode) {
                    const visiblePlans = planGroups.slice(0, visibleGroupLimit);
                    return visiblePlans.map((pg) => {
                      const planKey = `plan:${pg.key}`;
                      const planCollapsed = isGroupCollapsed(planKey);
                      return (
                        <React.Fragment key={planKey}>
                          <tr
                            onClick={() => toggleGroup(planKey)}
                            className="cursor-pointer select-none bg-emerald-50/90 hover:bg-emerald-100/70 transition-colors border-t-2 border-t-emerald-300"
                          >
                            <td
                              colSpan={columnHeaders.length}
                              style={{ borderInlineStart: '4px solid #047857' }}
                              className="border-b border-emerald-200 px-3 py-2 text-right"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <ChevronDown
                                    size={16}
                                    className={`text-emerald-700 transition-transform duration-200 ${planCollapsed ? 'rotate-90' : ''}`}
                                  />
                                  <span className="font-bold text-xs text-emerald-950">خطة: {pg.planLabel}</span>
                                  {pg.planDept && (
                                    <span className="px-2 py-0.5 rounded-md bg-white/90 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                                      {pg.planDept}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-emerald-900">
                                  <span>{formatNumber(pg.refGroups.length)} مرجع</span>
                                  <span>•</span>
                                  <span>{formatNumber(pg.goalCount)} هدف</span>
                                  <span>•</span>
                                  <span>{formatNumber(pg.taskCount)} مهمة</span>
                                  <span>•</span>
                                  <span>متوسط الإنجاز: {formatNumber(pg.avgProgress)}%</span>
                                  <span>•</span>
                                  <span className="font-bold">الموازنة: {num(pg.totalBudget)}</span>
                                </div>
                              </div>
                            </td>
                          </tr>
                          {!planCollapsed && pg.refGroups.map((rg) => renderRefGroup(rg, true))}
                        </React.Fragment>
                      );
                    });
                  }

                  return refGroups.slice(0, visibleGroupLimit).map((rg) => renderRefGroup(rg, false));
                })()}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={columnHeaders.length - 1} className="sticky bottom-0 z-10 bg-emerald-100 border border-gray-300 px-4 py-2 text-xs sm:text-sm font-bold text-emerald-900 text-center">مجموع الموازنة</td>
                  <td id="sheet-total" className="sticky bottom-0 z-10 bg-emerald-100 border border-gray-300 px-2 py-2 text-xs sm:text-sm font-bold text-emerald-900 text-center">{num(totalBudget)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {((allMode ? planGroups.length : refGroups.length) > visibleGroupLimit) && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleGroupLimit((prev) => prev + INITIAL_GROUP_LIMIT)}
                className="px-4 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition-colors"
              >
                تحميل المزيد (متبقي {formatNumber((allMode ? planGroups.length : refGroups.length) - visibleGroupLimit)} مجموعة)
              </button>
            </div>
          )}
        </>
      )}

      {typeof toolRunsCount === 'number' && toolRunsCount > 0 && (
        <p className="mt-3 text-xs text-gray-500">المراجع المرتبطة بتحليلات الأدوات (SWOT وغيرها) تفتح مباشرة بالنقر على «تفصيل المرجع».</p>
      )}

      {addTaskTarget && (
        <TaskModal
          open={Boolean(addTaskTarget)}
          onClose={() => {
            if (!savingTask) setAddTaskTarget(null);
          }}
          onSave={handleSaveTask}
          goalIndex={addTaskTarget.goalIndex}
          goalText={addTaskTarget.goalTitle}
          taskIndex={addTaskTarget.taskCount + 1}
          currentWeightSum={addTaskTarget.currentWeightSum}
          members={modalMembers}
        />
      )}
    </div>
  );
}
