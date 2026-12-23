import React, { useState, useEffect, useCallback, useMemo } from "react";
import { AlertTriangle, Check, ListChecks, Loader2, Pencil, Sparkles, X } from "lucide-react";
import clsx from "clsx";
import { toast } from "react-hot-toast";
import api from "@/lib/axios";
import type { SwotAnalysis, SwotStrategyKey, SwotQuadrantKey } from "@/types/swot";
export type GoalEditMeta =
  | { type: "traditional"; quadrantKey: string; itemIndex: number }
  | { type: "intersection"; strategyKey: SwotStrategyKey; itemIndex: number };

interface ReviewGoalsSectionProps {
  analysis: SwotAnalysis;
  goals: Record<string, { text: string; isAi: boolean }[]>;
  intersectionStrategies: Record<SwotStrategyKey, string[]>;
  smartifiedGoals: Record<string, string>;
  setSmartifiedGoals: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onUpdateGoalText?: (meta: GoalEditMeta, oldText: string, newText: string) => void;
  onContinueAsIs?: () => void;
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

export const ReviewGoalsSection: React.FC<ReviewGoalsSectionProps> = ({
  analysis,
  goals,
  intersectionStrategies,
  smartifiedGoals,
  setSmartifiedGoals,
  onUpdateGoalText,
  onContinueAsIs,
}) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [editingGoalKey, setEditingGoalKey] = useState<string | null>(null);
  const [editingSmartText, setEditingSmartText] = useState("");
  const [editingRawGoalId, setEditingRawGoalId] = useState<string | null>(null);
  const [editingRawText, setEditingRawText] = useState("");

  const startEditSmartGoal = (goalKey: string, currentSmartText: string) => {
    setEditingRawGoalId(null);
    setEditingGoalKey(goalKey);
    setEditingSmartText(currentSmartText);
  };

  const cancelEditSmartGoal = () => {
    setEditingGoalKey(null);
    setEditingSmartText("");
  };

  const saveEditSmartGoal = (goalKey: string) => {
    const trimmed = editingSmartText.trim();
    if (!trimmed) return;
    setSmartifiedGoals((prev) => ({ ...prev, [goalKey]: trimmed }));
    setEditingGoalKey(null);
    setEditingSmartText("");
    toast.success("تم تحديث الهدف الذكي");
  };

  const startEditRawGoal = (rowId: string, currentText: string) => {
    setEditingGoalKey(null);
    setEditingRawGoalId(rowId);
    setEditingRawText(currentText);
  };

  const cancelEditRawGoal = () => {
    setEditingRawGoalId(null);
    setEditingRawText("");
  };

  const saveEditRawGoal = (meta: GoalEditMeta, oldText: string) => {
    const trimmed = editingRawText.trim();
    if (!trimmed) {
      toast.error("لا يمكن ترك نص الهدف فارغاً");
      return;
    }
    if (trimmed !== oldText && onUpdateGoalText) {
      onUpdateGoalText(meta, oldText, trimmed);
      toast.success("تم تحديث الهدف بنجاح");
    }
    setEditingRawGoalId(null);
    setEditingRawText("");
  };



  // ——————————————————————————————————————————————
  // Goal Data Processing
  // ——————————————————————————————————————————————

  type GoalItem = {
    id: string;
    goal: string;
    source: string;
    sourceTexts: string[];
    isAi?: boolean;
    editMeta: GoalEditMeta;
  };
  const traditionalGoals: GoalItem[] = [];
  const intersectionGoals: GoalItem[] = [];

  const quadrants: SwotQuadrantKey[] = ["strengths", "weaknesses", "opportunities", "threats"];

  quadrants.forEach((quadrant) => {
    const items = analysis[quadrant] || [];

    items.forEach((item, idx) => {
      const key = `${quadrant}-${idx}`;
      const itemGoals = goals[key] || [];

      itemGoals.forEach((goalObj, gIdx) => {
        if (goalObj?.text?.trim()) {
          const sourceStr = `من ${QUADRANT_PREFIX[quadrant]}${ar(idx + 1)}`;
          traditionalGoals.push({
            id: `trad-${key}-${gIdx}`,
            goal: goalObj.text.trim(),
            source: sourceStr,
            sourceTexts: [item.title],
            isAi: goalObj.isAi,
            editMeta: { type: "traditional", quadrantKey: key, itemIndex: gIdx },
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
    strategies.forEach((strategyText, sIdx) => {
      if (strategyText.trim()) {
        const { label, texts } = detectIntersectionSource(strategyText.trim(), analysis, key);
        intersectionGoals.push({
          id: `inter-${key}-${sIdx}`,
          goal: strategyText.trim(),
          source: label,
          sourceTexts: texts,
          editMeta: { type: "intersection", strategyKey: key, itemIndex: sIdx },
        });
      }
    });
  });

  const allGoalsList = [...traditionalGoals, ...intersectionGoals];


  // ——————————————————————————————————————————————
  // Smart Goals
  // ——————————————————————————————————————————————

  const handleGenerateSmart = async () => {
    setIsGenerating(true);
    try {
      const allGoals = [...traditionalGoals, ...intersectionGoals].map(g => g.goal);
      if (allGoals.length === 0) return;

      const token = typeof window !== "undefined" ? localStorage.getItem("accessToken") : null;
      const res = await fetch("/api/tools/smartify-goals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ goals: allGoals }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message ?? `HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data?.smartGoals?.length) throw new Error("لم يتم إرجاع أي أهداف من النظام.");

      const newMapping: Record<string, string> = {};
      allGoals.forEach((g, i) => {
        if (data.smartGoals[i]) {
          newMapping[g] = data.smartGoals[i];
        }
      });
      setSmartifiedGoals(prev => ({ ...prev, ...newMapping }));
      toast.success("تم تحويل جميع الأهداف بنجاح!");
    } catch (err: any) {
      toast.error(err?.message ?? "تعذّر توليد الأهداف الذكية. يرجى المحاولة لاحقاً.");
    } finally {
      setIsGenerating(false);
    }
  };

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
              </tr>
            </thead>
            <tbody>
              {goalsList.map((g, index) => {
                const globalIndex = startIndex + index;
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
                            {editingGoalKey === g.goal ? (
                              <div className="flex flex-col gap-2">
                                <textarea
                                  rows={2}
                                  value={editingSmartText}
                                  onChange={(e) => setEditingSmartText(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                      e.preventDefault();
                                      saveEditSmartGoal(g.goal);
                                    } else if (e.key === "Escape") {
                                      cancelEditSmartGoal();
                                    }
                                  }}
                                  aria-label="تعديل الهدف الذكي"
                                  className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-200 resize-none"
                                  autoFocus
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => saveEditSmartGoal(g.goal)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    حفظ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={cancelEditSmartGoal}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold transition-colors"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    إلغاء
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-slate-800 font-bold leading-relaxed text-[15px]">
                                  {smartifiedGoals[g.goal]}
                                  <span className="inline-flex items-center gap-1 mx-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-600 border border-indigo-100 align-middle whitespace-nowrap">
                                    <Sparkles className="w-2.5 h-2.5" /> صياغة SMART
                                  </span>
                                </p>
                                <button
                                  type="button"
                                  onClick={() => startEditSmartGoal(g.goal, smartifiedGoals[g.goal])}
                                  aria-label="تعديل الهدف الذكي"
                                  title="تعديل الهدف الذكي"
                                  className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                            <div className="flex items-start gap-2 opacity-50 relative">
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
                        ) : editingRawGoalId === g.id ? (
                          <div className="flex flex-col gap-2">
                            <textarea
                              rows={2}
                              value={editingRawText}
                              onChange={(e) => setEditingRawText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  saveEditRawGoal(g.editMeta, g.goal);
                                } else if (e.key === "Escape") {
                                  cancelEditRawGoal();
                                }
                              }}
                              aria-label="تعديل الهدف الاستراتيجي"
                              className="w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-200 resize-none"
                              autoFocus
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => saveEditRawGoal(g.editMeta, g.goal)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                              >
                                <Check className="w-3.5 h-3.5" />
                                حفظ
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditRawGoal}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                                إلغاء
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-slate-700 font-semibold leading-relaxed text-[14px]">
                              {g.goal}
                              {g.isAi && (
                                <span className="inline-flex items-center gap-1 mx-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-600 border border-indigo-100 align-middle whitespace-nowrap">
                                  <Sparkles className="w-2.5 h-2.5" /> توليد ذكاء
                                </span>
                              )}
                            </p>
                            {onUpdateGoalText && (
                              <button
                                type="button"
                                onClick={() => startEditRawGoal(g.id, g.goal)}
                                aria-label="تعديل الهدف"
                                title="تعديل الهدف"
                                className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-5 text-center rounded-l-2xl">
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

  return (
    <>
    <div className="mt-6 flex flex-col gap-6">

      <div className="flex flex-col gap-1.5 mb-2">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center p-2.5 bg-emerald-50/80 text-emerald-600 rounded-xl shadow-sm ring-1 ring-emerald-500/10">
            <ListChecks className="w-5 h-5" />
          </span>
          <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
            استعراض الأهداف
          </h3>
        </div>
        <p className="text-[15px] text-slate-500 leading-relaxed max-w-2xl text-right">
          قائمة بجميع الأهداف الاستراتيجية التي تم استخراجها وصياغتها من التحليل (الاستراتيجيات التقليدية والتقاطعية).
        </p>
      </div>


      <div className="flex flex-col w-full">
        {renderGoalsTable(traditionalGoals, "الأهداف التقليدية", 0)}
        {renderGoalsTable(intersectionGoals, "الأهداف التقاطعية", traditionalGoals.length)}

        {/* قسم التوجيه لصياغة الأهداف بطريقة SMART — مفصول بصريًا عن زر التالي أسفل الصفحة */}
        {allGoalsList.length > 0 && (
          <div className="my-6 rounded-2xl border border-indigo-200/80 bg-gradient-to-b from-indigo-50/70 to-white p-6 sm:p-7 text-center shadow-sm">
            <div className="mx-auto max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100/80 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-700">
                <Sparkles className="w-3.5 h-3.5" />
                توصية هامة قبل إعداد الخطة التشغيلية
              </div>
              <p className="text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
                ننصح بشدة بصياغة الأهداف بطريقة SMART حتى تكون قابلة للقياس ومحددة بموعد
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-3xl mx-auto">
              <button
                id="smart-goals-generate-btn"
                type="button"
                onClick={handleGenerateSmart}
                disabled={isGenerating}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-[#1A4BE6] bg-[#1A4BE6] hover:bg-[#143BB8] disabled:opacity-60 disabled:cursor-not-allowed px-4 py-4 text-white text-sm font-bold shadow-sm transition-all"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>جارٍ الصياغة...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>صياغة بالذكاء الاصطناعي</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const first = allGoalsList[0];
                  if (!first) return;
                  if (smartifiedGoals[first.goal]) {
                    startEditSmartGoal(first.goal, smartifiedGoals[first.goal]);
                  } else {
                    startEditRawGoal(first.id, first.goal);
                  }
                  toast("يمكنك تعديل أي هدف مباشرة بالضغط على أيقونة التعديل بجانبه.");
                }}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 hover:border-indigo-300 px-4 py-4 text-slate-800 text-sm font-bold shadow-2xs transition-all"
              >
                <Pencil className="w-5 h-5 text-indigo-600" />
                <span>صياغة يدويًا</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onContinueAsIs) onContinueAsIs();
                }}
                className="flex flex-col items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-50 hover:border-amber-300 px-4 py-4 text-amber-900 text-xs sm:text-sm font-bold shadow-2xs transition-all leading-snug"
              >
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span>المتابعة بالأهداف كما هي (لا ننصح بذلك)</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
    </>
  );
};

export default ReviewGoalsSection;
