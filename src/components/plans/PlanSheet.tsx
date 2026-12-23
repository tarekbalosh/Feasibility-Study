import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  Download,
  Loader2,
  Building2,
  Briefcase,
  User,
  CheckCircle2,
  AlertCircle,
  Plus,
  Target,
  CheckSquare,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { getToolStartPath } from '@/config/tools.registry';
import {
  appendReturnTo,
  consumePlanReturnState,
  savePlanReturnState,
} from '@/utils/planReturnContext';
import { usePlanSheet } from '@/hooks/usePlans';
import { useOrgMembers } from '@/hooks/useOrg';
import api from '@/lib/axios';
import * as planService from '@/services/plan.service';
import { FilterBar, FilterItemConfig, FilterValues, DateRangeValue, useSourceFilterConfig } from '@/components/ui/filters';
import { TaskFormModal, type TaskFormData } from '@/components/tasks/TaskFormModal';
import { GoalFormModal, GoalFormPayload } from '@/components/plans/GoalFormModal';
import { formatDate, formatNumber } from '@/utils/formatters';
import {
  GROUP_BG,
  GROUP_ACCENTS,
  ROW_BATCH_SIZE,
  normalizeGoalGroups,
  sliceRowsByGoalBoundary,
  computeRowsSummary,
  cleanReferenceDetail,
} from '@/components/plans/sheetHelpers';

// ——————————————————————————————————————————————
// PlanSheet — «الجدول الشامل» المسطّح للخطة بنمط ملف Excel (RTL)
//  الصفوف تأتي مفلترة بالصلاحيات من الخادم؛ هذا المكوّن يعرض ويحفظ فقط.
// ——————————————————————————————————————————————

interface Member { id: string; name: string }

const REF: Record<string, { label: string; cls: string }> = {
  kpi: { label: 'KPI', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  management: { label: 'الإدارة', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  custom: { label: 'مخصص', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  swot: { label: 'تحليل SWOT', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  pest: { label: 'تحليل PEST', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  porter: { label: 'تحليل قوى بورتر الخمس', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  'feasibility-study': { label: 'دراسة الجدوى الذكية', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  need: { label: 'الإدارة', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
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

const num = (n: number) => formatNumber(Math.round(n || 0));

const Badge = ({ cls, children }: { cls: string; children: React.ReactNode }) => (
  <span className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-md text-xs font-semibold border ${cls}`}>{children}</span>
);

export default function PlanSheet({
  planId,
  members: membersProp = [],
  planName,
  departmentName,
  toolRunsCount,
  sourceRunId,
}: {
  planId: string | null;
  members?: Member[];
  planName?: string;
  departmentName?: string;
  toolRunsCount?: number;
  sourceRunId?: string;
}) {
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

  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [visibleRowLimit, setVisibleRowLimit] = useState(ROW_BATCH_SIZE);

  // Read initial values from router query
  const [search, setSearch] = useState(() =>
    typeof router.query.search === 'string'
      ? router.query.search
      : typeof router.query.q === 'string'
        ? router.query.q
        : ''
  );
  const [q, setQ] = useState(search);
  const [departmentId, setDepartmentId] = useState(() =>
    typeof router.query.departmentId === 'string' ? router.query.departmentId : ''
  );
  const [selectedPlanFilter, setSelectedPlanFilter] = useState(() =>
    typeof router.query.planId === 'string' ? router.query.planId : ''
  );
  const [sourceFilter, setSourceFilter] = useState(() => {
    const rawSrc = typeof router.query.source === 'string' ? router.query.source : '';
    if (rawSrc && rawSrc !== 'tool' && rawSrc !== 'project') return rawSrc;
    if (typeof router.query.tool === 'string') return router.query.tool;
    if (typeof router.query.type === 'string') return router.query.type;
    return '';
  });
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
    const rawSrc =
      typeof router.query.source === 'string' &&
      router.query.source !== 'tool' &&
      router.query.source !== 'project'
        ? router.query.source
        : typeof router.query.tool === 'string'
          ? router.query.tool
          : typeof router.query.type === 'string'
            ? router.query.type
            : undefined;
    if (rawSrc !== undefined && rawSrc !== sourceFilter) {
      setSourceFilter(rawSrc);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.start, router.query.end, router.query.source, router.query.tool, router.query.type]);

  const [exporting, setExporting] = useState(false);
  const allMode = planId === null;

  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Reset visible row batch when plan or filters change
  useEffect(() => {
    setVisibleRowLimit(ROW_BATCH_SIZE);
  }, [planId, q, departmentId, selectedPlanFilter, sourceFilter, assignee, status, importance, dateRange.from, dateRange.to]);

  // Sync filters to URL query params only when changed
  useEffect(() => {
    if (!router.isReady) return;
    const nextQuery: Record<string, any> = { ...router.query };

    if (q) nextQuery.search = q;
    else delete nextQuery.search;

    if (departmentId) nextQuery.departmentId = departmentId;
    else delete nextQuery.departmentId;

    if (allMode && selectedPlanFilter) nextQuery.planId = selectedPlanFilter;
    else delete nextQuery.planId;

    if (sourceFilter) nextQuery.source = sourceFilter;
    else if (nextQuery.source !== 'tool' && nextQuery.source !== 'project') delete nextQuery.source;
    delete nextQuery.tool;
    delete nextQuery.type;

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

    const currentStr = JSON.stringify(router.query);
    const nextStr = JSON.stringify(nextQuery);
    if (currentStr !== nextStr) {
      router.replace({ pathname: router.pathname, query: nextQuery }, undefined, { shallow: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMode, q, departmentId, selectedPlanFilter, sourceFilter, assignee, status, importance, dateRange.from, dateRange.to]);

  const filters = useMemo(
    () => ({
      q: q || undefined,
      planId: allMode && selectedPlanFilter ? selectedPlanFilter : undefined,
      departmentId: departmentId || undefined,
      source: sourceFilter || undefined,
      assignee: assignee || undefined,
      status: status || undefined,
      importance: importance || undefined,
      start: dateRange.from || undefined,
      end: dateRange.to || undefined,
    }),
    [allMode, q, selectedPlanFilter, departmentId, sourceFilter, assignee, status, importance, dateRange.from, dateRange.to]
  );

  const { data: sheet, isLoading, isError } = usePlanSheet(planId, filters);
  const rawRows: any[] = sheet?.rows ?? [];
  const filteredRows: any[] = useMemo(() => {
    if (!sourceRunId) return rawRows;
    return rawRows.filter((r) => r.sourceRun?.id === sourceRunId);
  }, [rawRows, sourceRunId]);

  const [highlightedRowKey, setHighlightedRowKey] = useState<string | null>(null);

  // الصفوف المسطّحة مرتبة بثبات: الخطة ← رقم الهدف ← المهام، مع دمج رأسي صحيح لكل هدف
  const rows = useMemo(() => normalizeGoalGroups(filteredRows), [filteredRows]);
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

  const summary = useMemo(() => {
    if (!sourceRunId && sheet?.summary) {
      return {
        totalGoals: sheet.summary.totalGoals ?? 0,
        totalTasks: sheet.summary.totalTasks ?? 0,
        overdueTasks: sheet.summary.overdueTasks ?? 0,
        avgProgress: sheet.summary.avgProgress ?? 0,
        totalBudget: sheet.summary.totalBudget ?? sheet?.totals?.budget ?? 0,
      };
    }
    return computeRowsSummary(rows);
  }, [sourceRunId, sheet?.summary, sheet?.totals?.budget, rows]);

  const totalBudget = summary.totalBudget;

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
            assigneeName: assigneeMember?.name || item.assignee || undefined,
            followerMemberId: followerMember?.id,
            followerName: followerMember?.name || item.follower || undefined,
            goalId: realGoalId,
          });
        }
      }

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

  const planOptions: { id: string; name: string }[] = useMemo(() => {
    if (!allMode) return [];
    const list = Array.isArray(sheet?.availablePlans) ? sheet.availablePlans : sheet?.plans ?? [];
    const m = new Map<string, string>();
    list.forEach((p: any) => {
      if (p?.id && p?.name) m.set(p.id, p.name);
    });
    return Array.from(m, ([id, name]) => ({ id, name }));
  }, [allMode, sheet?.availablePlans, sheet?.plans]);

  const planMetaMap = useMemo(() => {
    const m = new Map<string, any>();
    (sheet?.plans ?? []).forEach((p: any) => {
      if (p?.id) m.set(p.id, p);
    });
    return m;
  }, [sheet?.plans]);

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

  const th =
    'sticky top-0 z-20 bg-brand-navy text-white text-[11px] font-semibold px-3 py-2.5 text-right border border-white/10 whitespace-nowrap';
  const td = 'border border-gray-300/70 px-3 py-2 text-right align-middle text-[11px] leading-snug';

  const { filterConfig: sourceFilterConfig } = useSourceFilterConfig({ key: 'source' });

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

    list.push(sourceFilterConfig);

    if (allMode && planOptions.length > 0) {
      list.push({
        key: 'planId',
        label: 'الخطة',
        type: 'select',
        icon: Briefcase,
        isAllOptionLabel: 'جميع الخطط',
        options: planOptions.map((p) => ({ value: p.id, label: p.name })),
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
        { value: 'in_progress', label: 'قيد الإنجاز', dotColor: '#1A4BE6' },
        { value: 'not_started', label: 'لم تبدأ', dotColor: '#8792A8' },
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
  }, [allMode, departmentOptions, planOptions, sourceFilterConfig, members]);

  const currentFilterValues: FilterValues = useMemo(
    () => ({
      departmentId,
      ...(allMode ? { planId: selectedPlanFilter } : {}),
      source: sourceFilter,
      assignee,
      status,
      importance,
      dateRange,
    }),
    [allMode, departmentId, selectedPlanFilter, sourceFilter, assignee, status, importance, dateRange]
  );

  const handleFilterChange = (key: string, val: any) => {
    if (key === 'departmentId') setDepartmentId(val || '');
    else if (key === 'planId') setSelectedPlanFilter(val || '');
    else if (key === 'source') setSourceFilter(val || '');
    else if (key === 'assignee') setAssignee(val || '');
    else if (key === 'status') setStatus(val || '');
    else if (key === 'importance') setImportance(val || '');
    else if (key === 'dateRange') setDateRange((val as DateRangeValue) || {});
  };

  const handleClearAll = () => {
    setSearch('');
    setQ('');
    setDepartmentId('');
    setSelectedPlanFilter('');
    setSourceFilter('');
    setAssignee('');
    setStatus('');
    setImportance('');
    setDateRange({});
  };

  const hasFilters = Boolean(
    q ||
      departmentId ||
      (allMode && selectedPlanFilter) ||
      sourceFilter ||
      assignee ||
      status ||
      importance ||
      dateRange.from ||
      dateRange.to
  );

  const handleCreateGoal = async (data: GoalFormPayload) => {
    if (!planId) return;
    try {
      const isSwotStandAlone =
        sheet?.plan?.id === planId &&
        rows.some((r) => r.sourceRun?.id === planId && r.sourceRun?.toolSlug === 'swot');
      if (isSwotStandAlone) {
        await api.post(`/swot-goals/${planId}`, {
          goalText: data.title,
          sourceType: data.sourceType,
          toolSlug: data.toolSlug,
          departmentId: data.departmentId || null,
          referenceDetail: data.referenceDetail,
        });
      } else {
        await planService.createGoal(planId, {
          title: data.title,
          source: data.source,
          sourceType: data.sourceType,
          toolSlug: data.toolSlug,
          departmentId: data.departmentId || null,
          referenceType: data.referenceType,
          referenceDetail: data.referenceDetail,
          startDate: data.startDate || null,
          dueDate: data.dueDate || null,
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['plans'] }),
        queryClient.invalidateQueries({ queryKey: ['plan-sheet'] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-goals'] }),
        queryClient.invalidateQueries({ queryKey: ['custom-goal-sources'] }),
        queryClient.invalidateQueries({ queryKey: ['tool-runs'] }),
      ]);
      toast.success('تمت إضافة الهدف بنجاح');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'تعذّر إضافة الهدف');
      throw err;
    }
  };

  const hasDepartment = useMemo(() => {
    const planHasDept =
      !allMode &&
      Boolean(
        (departmentName && departmentName.trim() !== '' && departmentName.trim() !== '—') ||
          (sheet?.plan?.department?.name &&
            sheet.plan.department.name.trim() !== '' &&
            sheet.plan.department.name.trim() !== '—')
      );
    return (
      planHasDept ||
      rows.some((r) =>
        Boolean(r.departmentName && r.departmentName.trim() !== '' && r.departmentName.trim() !== '—')
      )
    );
  }, [allMode, departmentName, sheet?.plan?.department?.name, rows]);

  const columnHeaders: { label: string; minWidth: string }[] = useMemo(
    () => [
      ...(allMode ? [{ label: 'الخطة', minWidth: 'min-w-[150px]' }] : []),
      ...(hasDepartment ? [{ label: 'الإدارة / القسم', minWidth: 'min-w-[105px]' }] : []),
      { label: 'الهدف', minWidth: 'min-w-[210px]' },
      { label: 'مرجع الهدف', minWidth: 'min-w-[130px] max-w-[140px]' },
      { label: 'المهمة', minWidth: 'min-w-[165px]' },
      { label: 'وزنها النسبي', minWidth: 'min-w-[75px]' },
      { label: 'المسؤول', minWidth: 'min-w-[100px]' },
      { label: 'المعني بالمتابعة', minWidth: 'min-w-[100px]' },
      { label: 'الأهمية', minWidth: 'min-w-[80px]' },
      { label: 'الحالة', minWidth: 'min-w-[90px]' },
      { label: 'نسبة الإنجاز', minWidth: 'min-w-[80px]' },
      { label: 'نسبة إنجاز الهدف', minWidth: 'min-w-[100px]' },
      { label: 'الموازنة', minWidth: 'min-w-[90px]' },
    ],
    [allMode, hasDepartment]
  );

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
    const refMeta = rType ? REF[rType] : null;
    const detail = cleanReferenceDetail(
      r.referenceDetail ||
        (rType === 'management'
          ? r.departmentName && r.departmentName !== '—'
            ? r.departmentName
            : departmentName || ''
          : rType === 'kpi' || rType === 'custom'
            ? ''
            : r.sourceRun?.title || '')
    );
    const openHref =
      canEditPlan &&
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
      <div className="flex flex-col items-start gap-1 max-w-[130px]">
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
              title={`فتح تحليل: ${detail || refMeta.label}`}
              className={`inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-semibold border hover:brightness-95 transition-all ${refMeta.cls}`}
            >
              <span>{refMeta.label}</span>
              <ExternalLink size={10} className="shrink-0" />
            </Link>
          ) : (
            <span
              className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-md text-[11px] font-semibold border ${refMeta.cls}`}
            >
              {refMeta.label}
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

  const summaryCards = [
    { label: 'الأهداف', value: formatNumber(summary.totalGoals), icon: Target, cls: 'text-sky-600 bg-sky-50' },
    { label: 'المهام', value: formatNumber(summary.totalTasks), icon: CheckSquare, cls: 'text-indigo-600 bg-indigo-50' },
    { label: 'متوسط الإنجاز', value: `${formatNumber(summary.avgProgress)}%`, icon: TrendingUp, cls: 'text-amber-600 bg-amber-50' },
    { label: 'إجمالي الموازنة', value: num(summary.totalBudget), icon: Wallet, cls: 'text-teal-600 bg-teal-50' },
  ];

  const hasMoreRows = visibleRows.length < rows.length;

  return (
    <div dir="rtl">
      {/* شريط الفلاتر الموحد: إضافة + بحث + فلاتر + تصدير (مثبّت عند التمرير) */}
      <div className="sticky top-16 z-30 bg-gray-50/95 backdrop-blur-sm pt-2 pb-1 -mx-1 px-1">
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
              {canEditPlan && !allMode && planId && (
                <button
                  type="button"
                  onClick={() => setIsGoalModalOpen(true)}
                  className="inline-flex items-center gap-1.5 bg-brand-blue text-white px-3.5 h-10 rounded-lg text-xs sm:text-sm font-semibold hover:bg-brand-blue-hover transition-colors shrink-0 shadow-sm"
                >
                  <Plus size={16} /> إضافة هدف
                </button>
              )}
              <button
                id="sheet-export"
                onClick={exportXlsx}
                disabled={exporting || rows.length === 0}
                className="inline-flex items-center gap-2 border border-line bg-surface text-ink px-4 h-10 rounded-lg text-xs sm:text-sm font-semibold hover:bg-surface-subtle hover:border-line-strong disabled:opacity-50 transition-colors shrink-0"
              >
                {exporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} تصدير إلى Excel
              </button>
            </div>
          }
        />
      </div>

      {/* بطاقات الملخص أعلى الجدول — محسوبة من كامل البيانات المصفّاة */}
      {isLoading && !sheet ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 p-3.5 animate-pulse">
              <div className="h-3 bg-gray-200 rounded w-16 mb-2" />
              <div className="h-5 bg-gray-100 rounded w-12" />
            </div>
          ))}
        </div>
      ) : !isError && (rows.length > 0 || hasFilters) ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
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
                  <p className="text-base font-bold text-gray-900 tabular-nums">{c.value}</p>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {sheet?.scope === 'assigned' && (
        <p className="mb-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          تعرض هذه الصفحة المهام الموكلة إليك فقط (مسؤول أو معني بالمتابعة)، والمجاميع محسوبة عليها.
        </p>
      )}

      {isLoading && !sheet ? (
        <div className="flex justify-center py-16">
          <Loader2 className="animate-spin text-emerald-500" size={32} />
        </div>
      ) : isError ? (
        <div className="text-center py-12 text-red-600 font-medium">تعذّر تحميل الجدول.</div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <h3 className="text-lg font-bold text-gray-900 mb-2">
            {hasFilters ? 'لا توجد صفوف مطابقة' : 'لا توجد صفوف لعرضها'}
          </h3>
          <p className="text-gray-500 text-sm">
            {hasFilters ? 'جرّب تغيير البحث أو الفلاتر.' : 'ستظهر هنا الأهداف والمهام المصرّح لك برؤيتها.'}
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-auto max-h-[72vh] rounded-xl border border-gray-300 bg-white shadow-sm">
            <table id="plan-sheet-table" className="w-full border-collapse min-w-[1050px]">
              <thead>
                <tr>
                  {columnHeaders.map((col) => (
                    <th key={col.label} className={`${th} ${col.minWidth}`}>
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => {
                  const bg = { backgroundColor: GROUP_BG[r.groupIndex % GROUP_BG.length] };
                  const accentColor = GROUP_ACCENTS[r.groupIndex % GROUP_ACCENTS.length];
                  const stripeStyle = { ...bg, borderInlineStart: `4px solid ${accentColor}` };
                  const span = r.isGroupStart ? { rowSpan: r.groupSize } : null;
                  const gs = r.isGroupStart ? 'border-t border-t-gray-300' : '';
                  const meta = planMetaMap.get(r.planId);
                  const planHref =
                    meta?.sourceType === 'tool'
                      ? `/dashboard/plans/${r.planId}?source=tool`
                      : `/dashboard/plans/${r.planId}`;

                  const rowKey = r.goalId || r.rowId;
                  const isHighlighted = highlightedRowKey === rowKey;

                  return (
                    <tr
                      key={r.rowId}
                      data-goal-row-key={rowKey}
                      style={bg}
                      className={`${gs} ${isHighlighted ? 'ring-2 ring-inset ring-brand-blue/60 transition-shadow duration-300' : ''}`}
                    >
                      {allMode && span && (
                        <td {...span} style={stripeStyle} className={`${td} font-semibold`}>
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
                        <td
                          {...span}
                          style={!allMode ? stripeStyle : bg}
                          className={`${td} font-semibold`}
                        >
                          <div>
                            {r.departmentName && r.departmentName.trim() !== '' ? r.departmentName : '—'}
                          </div>
                        </td>
                      )}

                      {span && (
                        <td
                          {...span}
                          style={!allMode && !hasDepartment ? stripeStyle : bg}
                          className={`${td} font-semibold text-right leading-snug`}
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span>{r.goalTitle ?? '—'}</span>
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
                        <td {...span} style={bg} className={`${td} max-w-[140px] align-middle`}>
                          {renderRowSourceCell(r)}
                        </td>
                      )}

                      <td
                        className={`${td} text-right leading-snug`}
                        title={r.dueDate ? `الاستحقاق: ${formatDate(r.dueDate)}` : undefined}
                      >
                        {r.meansTitle ? (
                          r.meansTitle
                        ) : (
                          <span className="text-gray-400 text-xs">— بلا مهام —</span>
                        )}
                      </td>

                      <td className={td}>
                        {r.taskId ? (r.weight === null || r.weight === undefined ? '—' : `${formatNumber(r.weight)}%`) : ''}
                      </td>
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
                              <span
                                className="block h-full bg-emerald-500"
                                style={{ width: `${Math.min(100, Math.max(0, Number(r.goalProgress || 0)))}%` }}
                              />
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
              </tbody>
              <tfoot>
                <tr>
                  <td
                    colSpan={columnHeaders.length - 1}
                    className="sticky bottom-0 z-10 bg-surface-subtle border border-line px-4 py-2 text-xs sm:text-sm font-bold text-ink text-center"
                  >
                    مجموع الموازنة
                  </td>
                  <td
                    id="sheet-total"
                    className="sticky bottom-0 z-10 bg-surface-subtle border border-line px-2 py-2 text-xs sm:text-sm font-bold text-ink text-center tabular-nums"
                  >
                    {num(totalBudget)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {hasMoreRows && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleRowLimit((prev) => prev + ROW_BATCH_SIZE)}
                className="px-5 py-2 rounded-lg border border-line bg-surface text-ink text-xs sm:text-sm font-semibold hover:bg-surface-subtle hover:border-line-strong transition-colors"
              >
                تحميل المزيد (عرض {formatNumber(visibleRows.length)} من {formatNumber(rows.length)} صف)
              </button>
            </div>
          )}
        </>
      )}

      {typeof toolRunsCount === 'number' && toolRunsCount > 0 && (
        <p className="mt-3 text-xs text-gray-500">
          المراجع المرتبطة بتحليلات الأدوات (SWOT وغيرها) تفتح مباشرة بالنقر على «تفصيل المرجع».
        </p>
      )}

      {addTaskTarget && (
        <TaskFormModal
          open={Boolean(addTaskTarget)}
          onClose={() => {
            if (!savingTask) setAddTaskTarget(null);
          }}
          onSave={handleSaveTask}
          mode="add"
          goalId={addTaskTarget.goalId}
          goalIndex={addTaskTarget.goalIndex}
          goalText={addTaskTarget.goalTitle}
          taskIndex={addTaskTarget.taskCount + 1}
          currentWeightSum={addTaskTarget.currentWeightSum}
          members={modalMembers}
        />
      )}

      {isGoalModalOpen && (
        <GoalFormModal
          open={isGoalModalOpen}
          onClose={() => setIsGoalModalOpen(false)}
          onSave={handleCreateGoal}
          fixedPlan={
            planId
              ? {
                  id: planId,
                  name: planName || sheet?.plan?.name || 'الخطة التشغيلية',
                  departmentId: sheet?.plan?.department?.id || null,
                  departmentName: departmentName || sheet?.plan?.department?.name || null,
                }
              : null
          }
          defaultDepartmentName={departmentName || sheet?.plan?.department?.name}
        />
      )}
    </div>
  );
}
