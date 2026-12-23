import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "@/lib/axios";
import { formatNumber } from "@/utils/formatters";

interface DraftMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

interface EditableDraftTask {
  localId: string;
  selected: boolean;
  goalId: string;
  title: string;
  description: string;
  dueDate: string;
  priority: "low" | "medium" | "high";
  weight: string;
  cost: string;
  assigneeMemberId: string;
  followerMemberId: string;
  note?: string | null;
}

interface EditableGoalBlock {
  goalId: string;
  goalTitle: string;
  existingTasksCount: number;
  tasks: EditableDraftTask[];
}

interface AiPlanDraftModalProps {
  open: boolean;
  onClose: () => void;
  planId: string;
  planName?: string;
  goalsWithoutTasksCount?: number;
}

let localCounter = 1;
const makeLocalId = () => `draft-task-${localCounter++}`;

export const AiPlanDraftModal: React.FC<AiPlanDraftModalProps> = ({
  open,
  onClose,
  planId,
  planName,
  goalsWithoutTasksCount = 0,
}) => {
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);

  // مدخلات سياقية اختيارية (البيانات غير المخزّنة في قاعدة بيانات الشركة)
  const [onlyEmptyGoals, setOnlyEmptyGoals] = useState(goalsWithoutTasksCount > 0);
  const [availableResources, setAvailableResources] = useState("");
  const [teamSkills, setTeamSkills] = useState("");
  const [teamAvailability, setTeamAvailability] = useState("");

  const [step, setStep] = useState<"setup" | "review">("setup");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [source, setSource] = useState<"ai" | "fallback">("ai");
  const [missingInfo, setMissingInfo] = useState<string[]>([]);
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [goalBlocks, setGoalBlocks] = useState<EditableGoalBlock[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setOnlyEmptyGoals(goalsWithoutTasksCount > 0);
    setError(null);
  }, [open, goalsWithoutTasksCount]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isGenerating && !isApplying) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, isGenerating, isApplying, onClose]);

  const selectedTasks = useMemo(
    () =>
      goalBlocks.flatMap((g) =>
        g.tasks.filter((t) => t.selected && t.title.trim().length > 0)
      ),
    [goalBlocks]
  );

  const handleGenerate = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const res = await api.post(
        `/plans/${planId}/draft/generate`,
        {
          onlyEmptyGoals,
          availableResources: availableResources.trim() || undefined,
          teamSkills: teamSkills.trim() || undefined,
          teamAvailability: teamAvailability.trim() || undefined,
        },
        { skipToast: true }
      );

      const data = res.data?.data;
      if (!data) throw new Error("لم تصل بيانات المسودة من الخادم.");

      setSource(data.source === "ai" ? "ai" : "fallback");
      setMissingInfo(Array.isArray(data.missingInfo) ? data.missingInfo : []);
      setMembers(Array.isArray(data.availableMembers) ? data.availableMembers : []);
      setGoalBlocks(
        (data.goals || []).map((g: any) => ({
          goalId: g.goalId,
          goalTitle: g.goalTitle,
          existingTasksCount: g.existingTasksCount || 0,
          tasks: (g.suggestedTasks || []).map((t: any) => ({
            localId: makeLocalId(),
            selected: true,
            goalId: g.goalId,
            title: t.title || "",
            description: t.description || "",
            dueDate: t.dueDate || "",
            priority:
              t.priority === "low" || t.priority === "high" ? t.priority : "medium",
            weight:
              t.weight === null || t.weight === undefined ? "" : String(t.weight),
            cost: t.cost === null || t.cost === undefined ? "" : String(t.cost),
            assigneeMemberId: t.assigneeMemberId || "",
            followerMemberId: t.followerMemberId || "",
            note: t.note || null,
          })),
        }))
      );
      setStep("review");
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        err?.message ||
        "تعذّر توليد مسودة الخطة حاليًا.";
      setError(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const updateTask = (
    goalId: string,
    localId: string,
    patch: Partial<EditableDraftTask>
  ) => {
    setGoalBlocks((prev) =>
      prev.map((g) =>
        g.goalId !== goalId
          ? g
          : {
              ...g,
              tasks: g.tasks.map((t) =>
                t.localId === localId ? { ...t, ...patch } : t
              ),
            }
      )
    );
  };

  const removeTask = (goalId: string, localId: string) => {
    setGoalBlocks((prev) =>
      prev.map((g) =>
        g.goalId !== goalId
          ? g
          : { ...g, tasks: g.tasks.filter((t) => t.localId !== localId) }
      )
    );
  };

  const addTask = (goalId: string) => {
    setGoalBlocks((prev) =>
      prev.map((g) =>
        g.goalId !== goalId
          ? g
          : {
              ...g,
              tasks: [
                ...g.tasks,
                {
                  localId: makeLocalId(),
                  selected: true,
                  goalId,
                  title: "",
                  description: "",
                  dueDate: "",
                  priority: "medium",
                  weight: "",
                  cost: "",
                  assigneeMemberId: "",
                  followerMemberId: "",
                  note: null,
                },
              ],
            }
      )
    );
  };

  const handleApply = async () => {
    if (selectedTasks.length === 0) {
      setError("اختر مهمة واحدة على الأقل بعنوان صالح قبل الاعتماد.");
      return;
    }

    setIsApplying(true);
    setError(null);
    const memberMap = new Map(members.map((m) => [m.id, m]));

    try {
      const payload = selectedTasks.map((t) => {
        const assignee = t.assigneeMemberId ? memberMap.get(t.assigneeMemberId) : undefined;
        const follower = t.followerMemberId ? memberMap.get(t.followerMemberId) : undefined;
        const parsedWeight = t.weight.trim() === "" ? null : Number(t.weight);
        const parsedCost = t.cost.trim() === "" ? null : Number(t.cost);
        return {
          goalId: t.goalId,
          title: t.title.trim(),
          description: t.description.trim() || null,
          dueDate: t.dueDate || null,
          priority: t.priority,
          weight:
            parsedWeight !== null && !Number.isNaN(parsedWeight)
              ? Math.max(0, Math.min(100, Math.round(parsedWeight)))
              : null,
          cost:
            parsedCost !== null && !Number.isNaN(parsedCost) && parsedCost >= 0
              ? parsedCost
              : null,
          assigneeMemberId: assignee?.id ?? null,
          assigneeName: assignee?.name ?? null,
          followerMemberId: follower?.id ?? null,
          followerName: follower?.name ?? null,
        };
      });

      const res = await api.post(`/plans/${planId}/draft/apply`, { tasks: payload }, { skipToast: true });
      const createdCount = res.data?.data?.createdCount ?? payload.length;
      toast.success(`تم اعتماد وإسناد ${formatNumber(createdCount)} مهمة بنجاح.`);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["plan", planId] }),
        queryClient.invalidateQueries({ queryKey: ["plan-sheet", planId] }),
        queryClient.invalidateQueries({ queryKey: ["plans"] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-sheet"] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-tasks"] }),
      ]);

      setStep("setup");
      setGoalBlocks([]);
      onClose();
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        "تعذّر اعتماد المسودة وإضافة المهام.";
      setError(msg);
      toast.error(msg);
    } finally {
      setIsApplying(false);
    }
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-900/35 backdrop-blur-[2px] overflow-y-auto"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-plan-draft-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating && !isApplying) onClose();
      }}
    >
      <div
        className="flex min-h-full items-center justify-center p-3 sm:p-5"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isGenerating && !isApplying) onClose();
        }}
      >
        <div className="relative w-full max-w-4xl rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden flex flex-col max-h-[calc(100vh-2.5rem)] animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 bg-gradient-to-l from-indigo-50/70 to-white flex items-start justify-between gap-3 shrink-0">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="ai-plan-draft-title"
                  className="text-base sm:text-lg font-bold text-slate-900"
                >
                  توليد مسودة خطة تشغيلية بالذكاء الاصطناعي
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  {planName ? `خطة: ${planName} — ` : ""}
                  تُقترح المهام من بيانات الشركة المتاحة فقط مع توضيح أي معلومات ناقصة لمراجعتك قبل الاعتماد.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isGenerating || isApplying}
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
            {step === "setup" ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs sm:text-sm text-indigo-950 leading-relaxed">
                  سيقرأ النظام تلقائيًا: بيانات مساحة العمل، أهداف الخطة، والأعضاء النشطين في الفريق.
                  المعلومات غير المتوفرة (مثل مهارات الموظفين، توفّرهم، أو الميزانية) لن تُخمَّن،
                  بل ستظهر لك بوضوح للمراجعة أو يمكنك تزويدنا بها الآن اختياريًا.
                </div>

                <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyEmptyGoals}
                    onChange={(e) => setOnlyEmptyGoals(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    توليد مهام للأهداف التي لا تحتوي مهام فقط
                    {goalsWithoutTasksCount > 0 && ` (${formatNumber(goalsWithoutTasksCount)} أهداف)`}
                  </span>
                </label>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      الموارد والميزانية المتاحة (اختياري)
                    </label>
                    <textarea
                      rows={3}
                      value={availableResources}
                      onChange={(e) => setAvailableResources(e.target.value)}
                      placeholder="مثال: ميزانية ربع سنوية 50,000 ر.س، أدوات تصميم متوفرة..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      مهارات الموظفين وتخصصاتهم (اختياري)
                    </label>
                    <textarea
                      rows={3}
                      value={teamSkills}
                      onChange={(e) => setTeamSkills(e.target.value)}
                      placeholder="مثال: أحمد (تسويق رقمي)، سارة (تطوير برمجيات)..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      توفّر الموظفين وساعات عملهم (اختياري)
                    </label>
                    <textarea
                      rows={3}
                      value={teamAvailability}
                      onChange={(e) => setTeamAvailability(e.target.value)}
                      placeholder="مثال: أحمد دوام كامل، خالد متاح 15 ساعة أسبوعيًا..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* تنبيه المعلومات الناقصة */}
                {missingInfo.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>معلومات ناقصة لم تُفترض تلقائيًا — يرجى مراجعتها وتعديلها:</span>
                    </div>
                    <ul className="list-disc pr-5 space-y-1 text-xs sm:text-sm text-amber-800">
                      {missingInfo.map((info, idx) => (
                        <li key={idx}>{info}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    مصدر المسودة: {source === "ai" ? "ذكاء اصطناعي" : "مسودة هيكلية أولية"}
                  </span>
                  <button
                    type="button"
                    disabled={isGenerating || isApplying}
                    onClick={() => setStep("setup")}
                    className="inline-flex items-center gap-1.5 text-indigo-600 hover:underline font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    تعديل المدخلات وإعادة التوليد
                  </button>
                </div>

                {/* مراجعة وتعديل المهام المقترحة لكل هدف */}
                {goalBlocks.map((goal) => {
                  const activeGoalTasks = goal.tasks.filter((t) => t.selected);
                  const weightSum = activeGoalTasks.reduce(
                    (s, t) => s + (Number(t.weight) || 0),
                    0
                  );

                  return (
                    <div
                      key={goal.goalId}
                      className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-2xs"
                    >
                      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900">
                            {goal.goalTitle}
                          </h3>
                          {goal.existingTasksCount > 0 && (
                            <span className="text-[11px] text-slate-500">
                              يحتوي مسبقًا على {formatNumber(goal.existingTasksCount)} مهام
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                              weightSum === 100
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            مجموع الوزن: {formatNumber(weightSum)}%
                          </span>
                          <button
                            type="button"
                            onClick={() => addTask(goal.goalId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-indigo-300 text-xs font-semibold text-indigo-600 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            إضافة مهمة
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {goal.tasks.map((task) => (
                          <div
                            key={task.localId}
                            className={`p-4 space-y-3 transition-opacity ${
                              task.selected ? "bg-white" : "bg-slate-50/70 opacity-60"
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={task.selected}
                                onChange={(e) =>
                                  updateTask(goal.goalId, task.localId, {
                                    selected: e.target.checked,
                                  })
                                }
                                aria-label="تضمين المهمة"
                                className="mt-2.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                              />
                              <input
                                type="text"
                                value={task.title}
                                onChange={(e) =>
                                  updateTask(goal.goalId, task.localId, {
                                    title: e.target.value,
                                  })
                                }
                                placeholder="عنوان المهمة"
                                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                onClick={() => removeTask(goal.goalId, task.localId)}
                                aria-label="حذف المهمة من المسودة"
                                className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pr-6">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  الموعد
                                </label>
                                <input
                                  type="date"
                                  value={task.dueDate}
                                  onChange={(e) =>
                                    updateTask(goal.goalId, task.localId, {
                                      dueDate: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  الأهمية
                                </label>
                                <select
                                  value={task.priority}
                                  onChange={(e) =>
                                    updateTask(goal.goalId, task.localId, {
                                      priority: e.target.value as "low" | "medium" | "high",
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                                >
                                  <option value="low">منخفضة</option>
                                  <option value="medium">متوسطة</option>
                                  <option value="high">عالية</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  الوزن (%)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={task.weight}
                                  onChange={(e) =>
                                    updateTask(goal.goalId, task.localId, {
                                      weight: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  تكلفة المهمة
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step="0.01"
                                  placeholder="غير محددة"
                                  value={task.cost}
                                  onChange={(e) =>
                                    updateTask(goal.goalId, task.localId, {
                                      cost: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  المسؤول
                                </label>
                                <select
                                  value={task.assigneeMemberId}
                                  onChange={(e) =>
                                    updateTask(goal.goalId, task.localId, {
                                      assigneeMemberId: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                                >
                                  <option value="">غير محدد</option>
                                  {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                                  المتابع
                                </label>
                                <select
                                  value={task.followerMemberId}
                                  onChange={(e) =>
                                    updateTask(goal.goalId, task.localId, {
                                      followerMemberId: e.target.value,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-indigo-500"
                                >
                                  <option value="">غير محدد</option>
                                  {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {task.note && (
                              <p className="text-[11px] text-slate-500 pr-6">
                                ملاحظة: {task.note}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm font-semibold text-red-700"
              >
                {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              disabled={isGenerating || isApplying}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 transition-colors"
            >
              إلغاء
            </button>

            {step === "setup" ? (
              <button
                type="button"
                disabled={isGenerating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جارٍ إعداد المسودة...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>توليد المسودة للمراجعة</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                disabled={isApplying || selectedTasks.length === 0}
                onClick={handleApply}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm transition-colors"
              >
                {isApplying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جارٍ الاعتماد والإسناد...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    <span>
                      اعتماد وإسناد المهام ({formatNumber(selectedTasks.length)})
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default AiPlanDraftModal;
