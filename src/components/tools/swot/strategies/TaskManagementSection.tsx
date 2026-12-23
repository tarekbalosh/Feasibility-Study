import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/router";
import { ChevronLeft, ChevronRight, ListChecks, Sparkles, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import clsx from "clsx";
import { toast } from "react-hot-toast";
import api from "@/lib/axios";
import * as toolRunsService from "@/services/toolRuns.service";
import type { SwotAnalysis, SwotInput, SwotStrategyKey, SwotQuadrantKey } from "@/types/swot";
import { TasksAccordion, GoalTasksModal, GuidedGoalItem, Task } from "../tasks/TasksAccordion";
import { TasksDashboard, DashboardFilters } from "../tasks/TasksDashboard";
import { GenerationOverlay, GenerationOverlayStatus } from "@/components/ui/GenerationOverlay";

interface TaskManagementSectionProps {
  analysis: SwotAnalysis;
  runId?: string;
  input?: SwotInput;
  projectName?: string;
  goals: Record<string, { text: string; isAi: boolean }[]>;
  intersectionStrategies: Record<SwotStrategyKey, string[]>;
  smartifiedGoals: Record<string, string>;
  setSmartifiedGoals: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onBack?: () => void;
}

const QUADRANT_PREFIX: Record<SwotQuadrantKey, string> = {
  strengths: "ق",
  weaknesses: "ض",
  opportunities: "ف",
  threats: "ت",
};

const STRATEGY_LABELS: Record<SwotStrategyKey, string> = {
  so: "استراتيجية هجومية (قوة × فرصة)",
  wo: "استراتيجية تطويرية (ضعف × فرصة)",
  st: "استراتيجية دفاعية (قوة × تهديد)",
  wt: "استراتيجية انكفائية (ضعف × تهديد)",
};

import { formatNumber } from "@/utils/formatters";

const ar = (value: number): string => formatNumber(value);

export const TaskManagementSection: React.FC<TaskManagementSectionProps> = ({
  analysis,
  runId,
  input,
  projectName,
  goals,
  intersectionStrategies,
  smartifiedGoals,
  setSmartifiedGoals,
  onBack,
}) => {
  const router = useRouter();
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [overlayStatus, setOverlayStatus] = useState<GenerationOverlayStatus>("generating");
  const [overlayError, setOverlayError] = useState<string | undefined>(undefined);
  const [isTransitioningOut, setIsTransitioningOut] = useState(false);
  const generationInFlightRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  
  // ——————————————————————————————————————————————
  // Tasks State
  // ——————————————————————————————————————————————
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [members, setMembers] = useState<{ id: string; name: string; email: string }[]>([]);
  const [dashboardFilters, setDashboardFilters] = useState<DashboardFilters>({});

  // ——————————————————————————————————————————————
  // Goal Data Processing
  // ——————————————————————————————————————————————

  type GoalItem = { goal: string; source: string; sourceTexts: string[]; isAi?: boolean };
  const traditionalGoals: GoalItem[] = [];
  const intersectionGoals: GoalItem[] = [];

  const quadrants: SwotQuadrantKey[] = ["strengths", "weaknesses", "opportunities", "threats"];

  quadrants.forEach((quadrant) => {
    const items = analysis[quadrant] || [];

    items.forEach((item, idx) => {
      const key = `${quadrant}-${idx}`;
      const itemGoals = goals[key] || [];

      itemGoals.forEach((goalObj) => {
        if (goalObj?.text?.trim()) {
          const sourceStr = `من ${QUADRANT_PREFIX[quadrant]}${ar(idx + 1)}`;
          traditionalGoals.push({
            goal: goalObj.text.trim(),
            source: sourceStr,
            sourceTexts: [item.title],
            isAi: goalObj.isAi,
          });
        }
      });
    });
  });

  const detectIntersectionSource = (strategyText: string, analysis: SwotAnalysis, key: SwotStrategyKey): { label: string, texts: string[] } => {
    let sourceLabel = STRATEGY_LABELS[key];
    let sourceTexts: string[] = [];

    const findMatch = (quadrant: SwotQuadrantKey) => {
      const items = analysis[quadrant] || [];
      const idx = items.findIndex(item => strategyText.includes(item.title) || item.title.includes(strategyText));
      return idx !== -1 ? { idx, title: items[idx].title } : null;
    };

    if (key === "so") {
      const sMatch = findMatch("strengths");
      const oMatch = findMatch("opportunities");
      if (sMatch && oMatch) {
        sourceLabel = `استراتيجية هجومية (ق${ar(sMatch.idx + 1)} × ف${ar(oMatch.idx + 1)})`;
        sourceTexts = [`ق${ar(sMatch.idx + 1)}: ${sMatch.title}`, `ف${ar(oMatch.idx + 1)}: ${oMatch.title}`];
      } else if (sMatch) {
        sourceLabel = `استراتيجية هجومية (ق${ar(sMatch.idx + 1)} × فرصة)`;
        sourceTexts = [`ق${ar(sMatch.idx + 1)}: ${sMatch.title}`];
      } else if (oMatch) {
        sourceLabel = `استراتيجية هجومية (قوة × ف${ar(oMatch.idx + 1)})`;
        sourceTexts = [`ف${ar(oMatch.idx + 1)}: ${oMatch.title}`];
      }
    } else if (key === "wo") {
      const wMatch = findMatch("weaknesses");
      const oMatch = findMatch("opportunities");
      if (wMatch && oMatch) {
        sourceLabel = `استراتيجية تطويرية (ض${ar(wMatch.idx + 1)} × ف${ar(oMatch.idx + 1)})`;
        sourceTexts = [`ض${ar(wMatch.idx + 1)}: ${wMatch.title}`, `ف${ar(oMatch.idx + 1)}: ${oMatch.title}`];
      } else if (wMatch) {
        sourceLabel = `استراتيجية تطويرية (ض${ar(wMatch.idx + 1)} × فرصة)`;
        sourceTexts = [`ض${ar(wMatch.idx + 1)}: ${wMatch.title}`];
      } else if (oMatch) {
        sourceLabel = `استراتيجية تطويرية (ضعف × ف${ar(oMatch.idx + 1)})`;
        sourceTexts = [`ف${ar(oMatch.idx + 1)}: ${oMatch.title}`];
      }
    } else if (key === "st") {
      const sMatch = findMatch("strengths");
      const tMatch = findMatch("threats");
      if (sMatch && tMatch) {
        sourceLabel = `استراتيجية دفاعية (ق${ar(sMatch.idx + 1)} × ت${ar(tMatch.idx + 1)})`;
        sourceTexts = [`ق${ar(sMatch.idx + 1)}: ${sMatch.title}`, `ت${ar(tMatch.idx + 1)}: ${tMatch.title}`];
      } else if (sMatch) {
        sourceLabel = `استراتيجية دفاعية (ق${ar(sMatch.idx + 1)} × تهديد)`;
        sourceTexts = [`ق${ar(sMatch.idx + 1)}: ${sMatch.title}`];
      } else if (tMatch) {
        sourceLabel = `استراتيجية دفاعية (قوة × ت${ar(tMatch.idx + 1)})`;
        sourceTexts = [`ت${ar(tMatch.idx + 1)}: ${tMatch.title}`];
      }
    } else if (key === "wt") {
      const wMatch = findMatch("weaknesses");
      const tMatch = findMatch("threats");
      if (wMatch && tMatch) {
        sourceLabel = `استراتيجية انكفائية (ض${ar(wMatch.idx + 1)} × ت${ar(tMatch.idx + 1)})`;
        sourceTexts = [`ض${ar(wMatch.idx + 1)}: ${wMatch.title}`, `ت${ar(tMatch.idx + 1)}: ${tMatch.title}`];
      } else if (wMatch) {
        sourceLabel = `استراتيجية انكفائية (ض${ar(wMatch.idx + 1)} × تهديد)`;
        sourceTexts = [`ض${ar(wMatch.idx + 1)}: ${wMatch.title}`];
      } else if (tMatch) {
        sourceLabel = `استراتيجية انكفائية (ضعف × ت${ar(tMatch.idx + 1)})`;
        sourceTexts = [`ت${ar(tMatch.idx + 1)}: ${tMatch.title}`];
      }
    }

    return { label: sourceLabel, texts: sourceTexts };
  };

  const strategyKeys: SwotStrategyKey[] = ["so", "wo", "st", "wt"];
  strategyKeys.forEach((key) => {
    const strategies = intersectionStrategies[key] || [];
    strategies.forEach((strategyText) => {
      if (strategyText.trim()) {
        const { label, texts } = detectIntersectionSource(strategyText.trim(), analysis, key);
        intersectionGoals.push({ goal: strategyText.trim(), source: label, sourceTexts: texts });
      }
    });
  });

  const allGoalsList = [...traditionalGoals, ...intersectionGoals];

  // ——————————————————————————————————————————————
  // Load Tasks & Members
  // ——————————————————————————————————————————————

  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [goalsSynced, setGoalsSynced] = useState(false);
  const [isGuidedModalOpen, setIsGuidedModalOpen] = useState(false);
  const [currentGoalIndex, setCurrentGoalIndex] = useState(0);
  const autoOpenedRef = useRef(false);
  const prevAllCompletedRef = useRef<boolean | null>(null);

  const fetchTasks = useCallback(async () => {
    try {
      setIsLoadingTasks(true);
      const res = await api.get(`/swot-tasks/analysis/${analysis.id}`, { skipToast: true });
      setAllTasks(res.data?.tasks || []);
    } catch {
      // silent — tasks are optional
    } finally {
      setIsLoadingTasks(false);
      setTasksLoaded(true);
    }
  }, [analysis.id]);

  const fetchMembers = useCallback(async () => {
    try {
      const wsRes = await api.get("/workspaces", { skipToast: true, silent: true });
      const wsId = wsRes.data?.current?.id;
      if (!wsId) return;
      const membersRes = await api.get(`/workspaces/${wsId}/members`, { skipToast: true, silent: true });
      const membersList = (membersRes.data?.data || [])
        .filter((m: any) => m.status === "active")
        .map((m: any) => ({
          id: m.id,
          name: m.user?.name || m.name || m.email.split("@")[0],
          email: m.email,
          role: m.role,
        }));
      setMembers(membersList);
    } catch {
      // fallback: empty members
    }
  }, []);

  // ——————————————————————————————————————————————
  // Auto-sync goals to DB
  // ——————————————————————————————————————————————
  // عند فتح الصفحة: نجلب الأهداف المحفوظة، ونُنشئ تلقائياً
  // كل هدف محلّي لم يُحفظ بعد — حتى يظهر أكورديون المهام
  // أسفل كل هدف بدون أي شرط مسبق.

  const [dbGoals, setDbGoals] = useState<{ id: string; goalText: string }[]>([]);
  const [isSyncingGoals, setIsSyncingGoals] = useState(false);

  const syncInFlightRef = useRef<Promise<void> | null>(null);

  const syncGoalsToDb = useCallback(async () => {
    if (allGoalsList.length === 0) return;
    // شغّل مزامنة واحدة فقط في كل مرة لمنع إنشاء أهداف مكررة
    if (syncInFlightRef.current) return syncInFlightRef.current;
    const run = (async () => {
    setIsSyncingGoals(true);
    try {
      // 1. جلب الأهداف الموجودة
      const res = await api.get(`/swot-goals/${analysis.id}`, { skipToast: true, silent: true });
      const existing: { id: string; goalText: string }[] = res.data?.goals || [];
      const existingTexts = new Set(existing.map((g) => g.goalText));

      // 2. إنشاء الأهداف الناقصة
      const newGoals: { id: string; goalText: string }[] = [];
      for (const g of allGoalsList) {
        if (!existingTexts.has(g.goal)) {
          try {
            const createRes = await api.post(
              `/swot-goals/${analysis.id}`,
              { goalText: g.goal },
              { skipToast: true, silent: true }
            );
            if (createRes.data?.goal) {
              newGoals.push({
                id: createRes.data.goal.id,
                goalText: createRes.data.goal.goalText,
              });
            }
          } catch {
            // skip failed — goal may already exist (race)
          }
        }
      }

      // الأقدم أولاً: نُبقي هدفاً واحداً لكل نص
      const seen = new Set<string>();
      const unique = [...existing, ...newGoals].filter((g) => {
        if (seen.has(g.goalText)) return false;
        seen.add(g.goalText);
        return true;
      });
      setDbGoals(unique);
    } catch {
      // silent — goals will just miss the accordion
    } finally {
      setIsSyncingGoals(false);
      setGoalsSynced(true);
    }
    })();
    syncInFlightRef.current = run;
    try {
      await run;
    } finally {
      syncInFlightRef.current = null;
    }
  }, [analysis.id, allGoalsList.length]); // only re-run when goals list size changes

  useEffect(() => {
    syncGoalsToDb();
    fetchTasks();
    fetchMembers();
  }, [syncGoalsToDb, fetchTasks, fetchMembers]);

  // Match local goals with DB goals
  const goalMapping = useMemo(() => {
    return allGoalsList.map((g, index) => {
      // Try to find the matching DB goal by text
      const dbGoal = dbGoals.find((dg) => dg.goalText === g.goal);
      return {
        ...g,
        globalIndex: index + 1,
        dbGoalId: dbGoal?.id || null,
      };
    });
  }, [allGoalsList, dbGoals]);

  const tasksByGoalId = useMemo(() => {
    const map: Record<string, Task[]> = {};
    allTasks.forEach((t) => {
      if (!map[t.goalId]) map[t.goalId] = [];
      map[t.goalId].push(t);
    });
    return map;
  }, [allTasks]);

  const guidedGoals: GuidedGoalItem[] = useMemo(() => {
    return goalMapping
      .filter((g): g is typeof g & { dbGoalId: string } => Boolean(g.dbGoalId))
      .map((g) => ({
        goalId: g.dbGoalId,
        goalIndex: g.globalIndex,
        goalText: g.goal,
        tasks: tasksByGoalId[g.dbGoalId] || [],
      }));
  }, [goalMapping, tasksByGoalId]);

  const emptyGoalsCount = useMemo(() => {
    return guidedGoals.filter((g) => g.tasks.length === 0).length;
  }, [guidedGoals]);

  const hasEmptyGoals =
    guidedGoals.length > 0 && tasksLoaded && goalsSynced && emptyGoalsCount > 0;

  const allGoalsHaveTasks =
    guidedGoals.length > 0 && tasksLoaded && goalsSynced && emptyGoalsCount === 0;

  // الفتح التلقائي مرة واحدة لكل جلسة عند وجود هدف واحد على الأقل بلا مهام
  useEffect(() => {
    if (!tasksLoaded || !goalsSynced || autoOpenedRef.current || guidedGoals.length === 0) {
      return;
    }
    autoOpenedRef.current = true;

    const storageKey = `swot_guided_flow_opened_${analysis.id}`;
    try {
      if (sessionStorage.getItem(storageKey) === "1") {
        return;
      }
    } catch {
      // ignore storage errors
    }

    const firstEmptyIdx = guidedGoals.findIndex((g) => g.tasks.length === 0);
    if (firstEmptyIdx !== -1) {
      setCurrentGoalIndex(firstEmptyIdx);
      setIsGuidedModalOpen(true);
      try {
        sessionStorage.setItem(storageKey, "1");
      } catch {
        // ignore storage errors
      }
    }
  }, [tasksLoaded, goalsSynced, guidedGoals, analysis.id]);

  // إشعار عند اكتمال مهام جميع الأهداف
  useEffect(() => {
    if (!tasksLoaded || !goalsSynced || guidedGoals.length === 0) return;
    const allHaveTasks = guidedGoals.every((g) => g.tasks.length > 0);
    if (prevAllCompletedRef.current === false && allHaveTasks) {
      toast.success("تمت إضافة مهام لجميع الأهداف");
    }
    prevAllCompletedRef.current = allHaveTasks;
  }, [tasksLoaded, goalsSynced, guidedGoals]);





  // ——————————————————————————————————————————————
  // Filtered tasks for dashboard
  // ——————————————————————————————————————————————

  const activeGoalIds = useMemo(() => {
    return new Set(goalMapping.map((g) => g.dbGoalId).filter(Boolean));
  }, [goalMapping]);

  const validTasks = useMemo(() => {
    return allTasks.filter((t) => activeGoalIds.has(t.goalId));
  }, [allTasks, activeGoalIds]);

  const filteredTasks = useMemo(() => {
    let result = [...validTasks];
    const f = dashboardFilters;
    if (f.goalIndex) result = result.filter((t) => t.goalIndex === f.goalIndex);
    if (f.assignee) result = result.filter((t) => t.assignee === f.assignee);
    if (f.follower) result = result.filter((t) => t.follower === f.follower);
    if (f.status) result = result.filter((t) => t.status === f.status);
    if (f.priority) result = result.filter((t) => t.priority === f.priority);
    if (f.dueDateFrom) result = result.filter((t) => new Date(t.dueDate) >= new Date(f.dueDateFrom!));
    if (f.dueDateTo) result = result.filter((t) => new Date(t.dueDate) <= new Date(f.dueDateTo!));
    return result;
  }, [validTasks, dashboardFilters]);

  const filteredTasksPerGoal = useMemo(() => {
    const map: Record<string, Task[]> = {};
    filteredTasks.forEach((t) => {
      if (!map[t.goalId]) map[t.goalId] = [];
      map[t.goalId].push(t);
    });
    return map;
  }, [filteredTasks]);

  const hasActiveFilters = Object.values(dashboardFilters).some(Boolean);


  const getBadgeStyle = (source: string) => {
    if (source.includes("هجومية") || source.includes("من ق")) return "bg-emerald-50 text-emerald-700 ring-emerald-600/20";
    if (source.includes("تطويرية") || source.includes("من ض")) return "bg-amber-50 text-amber-700 ring-amber-600/20";
    if (source.includes("من ف")) return "bg-sky-50 text-sky-700 ring-sky-600/20";
    if (source.includes("دفاعية") || source.includes("من ت") || source.includes("انكفائية")) return "bg-rose-50 text-rose-700 ring-rose-600/20";
    return "bg-slate-50 text-slate-600 ring-slate-500/20";
  };

  const getBadgeBg = (source: string) => {
    if (source.includes("هجومية") || source.includes("من ق")) return "bg-emerald-50";
    if (source.includes("تطويرية") || source.includes("من ض")) return "bg-amber-50";
    if (source.includes("من ف")) return "bg-sky-50";
    if (source.includes("دفاعية") || source.includes("من ت") || source.includes("انكفائية")) return "bg-rose-50";
    return "bg-slate-50";
  };

  if (traditionalGoals.length === 0 && intersectionGoals.length === 0) {
    return null;
  }

  const renderGoalsTable = (goalsList: GoalItem[], title: string, startIndex: number = 0) => {
    if (goalsList.length === 0) return null;
    return (
      <div className="mb-8 w-full">
        <h4 className="text-lg font-bold text-slate-800 mb-4">{title}</h4>
        <div className="overflow-x-auto pb-4 px-1">
          <table className="w-full text-right border-separate border-spacing-y-3">
            <thead>
              <tr>
                <th className="px-6 py-2 font-bold text-slate-400 text-[11px] uppercase tracking-wider w-20 text-center">رقم الهدف</th>
                <th className="px-6 py-2 font-bold text-slate-400 text-[11px] uppercase tracking-wider">الهدف الاستراتيجي</th>
                <th className="px-6 py-2 font-bold text-slate-400 text-[11px] uppercase tracking-wider w-48 text-center">المصدر</th>
                <th className="px-6 py-2 font-bold text-slate-400 text-[11px] uppercase tracking-wider w-36 text-center">المهام</th>
              </tr>
            </thead>
            <tbody>
              {goalsList.map((g, index) => {
                const globalIndex = startIndex + index;
                const goalInfo = goalMapping[globalIndex];
                const goalTasks = goalInfo?.dbGoalId ? (filteredTasksPerGoal[goalInfo.dbGoalId] || []) : [];
                
                // Hide goals that have no tasks IF a filter is active
                if (hasActiveFilters && goalTasks.length === 0) return null;

                return (
                  <React.Fragment key={index}>
                    <tr className="group bg-white hover:bg-sky-50/40 transition-all duration-300 shadow-[0_2px_8px_-4px_rgba(0,0,0,0.05)] hover:shadow-md ring-1 ring-slate-200/60 hover:ring-sky-200">
                      <td className="px-6 py-5 text-center rounded-r-2xl">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-slate-50 text-slate-500 font-bold text-xs group-hover:bg-white group-hover:text-sky-600 group-hover:shadow-sm ring-1 ring-slate-200/50 transition-all">
                          {ar(globalIndex + 1)}
                        </span>
                      </td>
                      <td className="px-6 py-5">
                        {smartifiedGoals[g.goal] ? (
                          <div className="flex flex-col gap-3">
                            <p className="text-slate-800 font-bold leading-relaxed text-[15px]">
                              {smartifiedGoals[g.goal]}
                              <span className="inline-flex items-center gap-1 mx-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-600 border border-indigo-100 align-middle whitespace-nowrap">
                                <Sparkles className="w-2.5 h-2.5" /> صياغة SMART
                              </span>
                            </p>
                            <div className="flex items-start gap-2 opacity-50 relative">
                              <div className="absolute inset-x-0 top-1/2 h-px bg-slate-400"></div>
                              <p className="text-slate-500 font-semibold leading-relaxed text-[13px]">
                                {g.goal}
                              </p>
                              {g.isAi && (
                                <span className="inline-flex shrink-0 items-center gap-1 mx-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50/50 text-indigo-600/50 border border-indigo-100/50 align-middle whitespace-nowrap relative z-10">
                                  <Sparkles className="w-2.5 h-2.5" /> توليد ذكاء
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="text-slate-700 font-semibold leading-relaxed text-[14px]">
                            {g.goal}
                            {g.isAi && (
                              <span className="inline-flex items-center gap-1 mx-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-600 border border-indigo-100 align-middle whitespace-nowrap">
                                <Sparkles className="w-2.5 h-2.5" /> توليد ذكاء
                              </span>
                            )}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-5 text-center border-b-0">
                        <div className="relative group/tooltip inline-block">
                          <span className={clsx(
                            "inline-flex items-center justify-center px-4 py-2 rounded-xl text-[12px] font-bold leading-none whitespace-nowrap ring-1 ring-inset shadow-sm transition-colors group-hover:shadow-none cursor-help",
                            getBadgeStyle(g.source)
                          )}>
                            {g.source}
                          </span>
                          {g.sourceTexts.length > 0 && (
                            <div className={clsx(
                              "absolute opacity-0 invisible group-hover/tooltip:opacity-100 group-hover/tooltip:visible transition-all duration-300 bottom-full left-0 sm:left-1/2 sm:-translate-x-1/2 mb-2 w-max max-w-[260px] text-xs rounded-xl p-3 shadow-xl z-10 pointer-events-none translate-y-1 group-hover/tooltip:translate-y-0 text-right ring-1 ring-inset",
                              getBadgeStyle(g.source)
                            )}>
                              <div className="flex flex-col gap-1.5 whitespace-normal">
                                {g.sourceTexts.map((text, i) => (
                                  <span key={i} className="block leading-relaxed">{text}</span>
                                ))}
                              </div>
                              <div className={clsx("hidden sm:block absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 ring-1 ring-inset ring-[inherit]", getBadgeBg(g.source))}></div>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-5 text-center rounded-l-2xl border-b-0 border-r border-slate-100">
                        {goalInfo?.dbGoalId ? (
                          <TasksAccordion
                            goalId={goalInfo.dbGoalId}
                            goalIndex={globalIndex + 1}
                            goalText={g.goal}
                            tasks={goalTasks}
                            onTasksChange={async () => { await fetchTasks(); await syncGoalsToDb(); }}
                            members={members}
                            defaultCurrency="SAR"
                            onOpen={() => {
                              const idx = guidedGoals.findIndex((gg) => gg.goalId === goalInfo.dbGoalId);
                              if (idx !== -1) {
                                setCurrentGoalIndex(idx);
                                setIsGuidedModalOpen(true);
                              }
                            }}
                          />
                        ) : isSyncingGoals ? (
                          <div className="flex items-center justify-center text-[10px] text-slate-400 gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            جاري الإعداد...
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const handleGeneratePlan = useCallback(async () => {
    if (generationInFlightRef.current || allGoalsList.length === 0) return;
    generationInFlightRef.current = true;
    setIsGeneratingPlan(true);
    setOverlayStatus("generating");
    setOverlayError(undefined);
    setIsTransitioningOut(false);
    setOverlayOpen(true);

    const targetRunId = runId || analysis.id;
    const targetPlanPath = `/dashboard/plans/${targetRunId}?source=tool`;
    void router.prefetch(targetPlanPath);

    try {
      const updatedOutput: SwotAnalysis = {
        ...analysis,
        traditionalGoals: goals,
        strategies: intersectionStrategies,
        smartifiedGoals,
        strategiesReviewed: true,
      };

      const savePromise = toolRunsService.saveToolRun({
        id: runId || undefined,
        toolSlug: "swot",
        title: projectName?.trim() || input?.projectName?.trim() || "تحليل SWOT",
        summary: analysis.summary?.slice(0, 300) || undefined,
        input: input ?? {
          projectName: projectName?.trim() || "تحليل SWOT",
          sector: "",
          description: "",
          stage: "idea",
        },
        output: updatedOutput,
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.")), 30_000)
      );

      const minDisplayDelay = new Promise<void>((resolve) => setTimeout(resolve, 2500));

      const [saved] = await Promise.all([
        Promise.race([savePromise, timeoutPromise]),
        minDisplayDelay,
      ]);

      if (!isMountedRef.current) return;

      const finalId = saved?.id || targetRunId;
      const finalPath = `/dashboard/plans/${finalId}?source=tool`;
      if (finalId !== targetRunId) {
        void router.prefetch(finalPath);
      }

      setOverlayStatus("success");
      await new Promise<void>((resolve) => setTimeout(resolve, 800));
      if (!isMountedRef.current) return;

      setIsTransitioningOut(true);
      await new Promise<void>((resolve) => setTimeout(resolve, 200));
      if (!isMountedRef.current) return;

      toast.success("تم حفظ الخطة في الخطط التشغيلية بنجاح");
      await router.push(finalPath);
    } catch (err: any) {
      if (!isMountedRef.current) return;
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        "تعذّر توليد الخطة. يرجى المحاولة مرة أخرى.";
      setOverlayStatus("error");
      setOverlayError(errMsg);
      setIsGeneratingPlan(false);
      generationInFlightRef.current = false;
    }
  }, [
    allGoalsList.length,
    analysis,
    goals,
    input,
    intersectionStrategies,
    projectName,
    router,
    runId,
    smartifiedGoals,
  ]);

  return (
    <>
    <div className="mt-6 flex flex-col gap-6">

      <div className="flex flex-col gap-1.5 mb-2">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center p-2.5 bg-emerald-50/80 text-emerald-600 rounded-xl shadow-sm ring-1 ring-emerald-500/10">
            <ListChecks className="w-5 h-5" />
          </span>
          <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
            إدارة المهام الاستراتيجية
          </h3>
        </div>
        <p className="text-[15px] text-slate-500 leading-relaxed max-w-2xl text-right">
          هنا يمكنك تقسيم أهدافك الاستراتيجية إلى مهام تنفيذية قابلة للقياس، وتوزيع المهام على فريق العمل ومتابعة الإنجاز.
        </p>
      </div>

      {/* Dashboard Summary */}
      {validTasks.length > 0 && (
        <TasksDashboard
          tasks={filteredTasks}
          goalsCount={allGoalsList.length}
          defaultCurrency="SAR"
          filters={dashboardFilters}
          onFiltersChange={setDashboardFilters}
          members={members}
        />
      )}

      <div className="flex flex-col w-full">
        {renderGoalsTable(traditionalGoals, "الأهداف التقليدية", 0)}
        {renderGoalsTable(intersectionGoals, "الأهداف التقاطعية", traditionalGoals.length)}
      </div>

      <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              disabled={isGeneratingPlan}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 border border-slate-200 text-sm font-bold rounded-xl shadow-sm transition-colors"
            >
              <ChevronRight className="w-4 h-4 shrink-0" />
              السابق: استعراض الأهداف
            </button>
          )}
          {hasEmptyGoals ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                لم تُضف مهام لـ {ar(emptyGoalsCount)} أهداف. يمكنك توليد الخطة الآن وإضافة المهام لاحقًا.
              </span>
            </div>
          ) : allGoalsHaveTasks ? (
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>تمت إضافة مهام لجميع الأهداف</span>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col sm:items-end gap-1.5">
          <button
            type="button"
            onClick={() => void handleGeneratePlan()}
            disabled={isGeneratingPlan || allGoalsList.length === 0}
            className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-[#1A4BE6] hover:bg-[#143BB8] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-sm transition-colors"
          >
            {isGeneratingPlan ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                جارٍ توليد الخطة...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 shrink-0" />
                توليد الخطة
                <ChevronLeft className="w-4 h-4 shrink-0" />
              </>
            )}
          </button>
          {hasEmptyGoals && (
            <span className="text-[11px] text-slate-500 text-center sm:text-left">
              يمكنك إضافة المهام لاحقًا من صفحة الخطة.
            </span>
          )}
        </div>
      </div>
    </div>

    <GoalTasksModal
      open={isGuidedModalOpen}
      onClose={() => setIsGuidedModalOpen(false)}
      goals={guidedGoals}
      currentGoalIndex={currentGoalIndex}
      onChangeGoalIndex={setCurrentGoalIndex}
      onFinish={async () => {
        setIsGuidedModalOpen(false);
        await fetchTasks();
      }}
      onTasksChange={async () => {
        await fetchTasks();
        await syncGoalsToDb();
      }}
      members={members}
      defaultCurrency="SAR"
    />

    <GenerationOverlay
      open={overlayOpen}
      status={overlayStatus}
      errorDetail={overlayError}
      isTransitioningOut={isTransitioningOut}
      onRetry={() => void handleGeneratePlan()}
      onBack={() => {
        setOverlayOpen(false);
        setOverlayStatus("generating");
        setOverlayError(undefined);
        setIsGeneratingPlan(false);
        generationInFlightRef.current = false;
      }}
    />
    </>
  );
};

export default TaskManagementSection;
