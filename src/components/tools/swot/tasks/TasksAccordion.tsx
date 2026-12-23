import React, { useState, useCallback, useEffect, useRef } from "react";
import { formatCurrency as formatLatnCurrency, formatDate, formatNumber } from "@/utils/formatters";
import {
  ChevronDown,
  Plus,
  Pencil,
  Trash2,
  Copy,
  ClipboardList,
  Loader2,
  AlertCircle,
  X,
  BarChart2,
  TrendingUp,
  Sigma,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  DollarSign,
  Eye,
  Flag,
  Percent,
  User,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "react-hot-toast";
import api from "@/lib/axios";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { TaskFormModal, type TaskFormData } from "@/components/tasks/TaskFormModal";

// ——————————————————————————————————————————————
// Types
// ——————————————————————————————————————————————

export interface Task {
  id: string;
  goalId: string;
  goalIndex: number;
  taskIndex: number;
  title: string;
  dueDate: string;
  assignee: string;
  follower: string;
  weight: number;
  cost: number;
  currency: string;
  priority: "normal" | "medium" | "high";
  status: "not_started" | "in_progress" | "overdue" | "completed";
  progress: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  budgetDistribution?: {
    mode: "lump" | "monthly" | "custom";
    monthly: number[];
    lumpMonth?: number;
    startMonth?: number;
    endMonth?: number;
  };
}

export interface GuidedGoalItem {
  goalId: string;
  goalIndex: number;
  goalText: string;
  tasks: Task[];
}

export interface GoalTasksModalProps {
  open: boolean;
  onClose: () => void;
  goals: GuidedGoalItem[];
  currentGoalIndex: number;
  onChangeGoalIndex: (index: number) => void;
  onFinish?: () => void;
  onTasksChange: () => void | Promise<void>;
  members: { id: string; name: string; email: string; role?: string }[];
  defaultCurrency?: string;
}

interface TasksAccordionProps {
  goalId: string;
  goalIndex: number;
  goalText: string;
  tasks: Task[];
  onTasksChange: () => void | Promise<void>;
  members: { id: string; name: string; email: string; role?: string }[];
  defaultCurrency?: string;
  onOpen?: () => void;
}

// ——————————————————————————————————————————————
// Helpers
// ——————————————————————————————————————————————

const ar = (value: number): string => formatNumber(value);

const formatCurrency = (amount: number, currency: string): string =>
  formatLatnCurrency(amount, currency);

const PRIORITY_BADGE: Record<string, { label: string; class: string }> = {
  high: { label: "عالية", class: "bg-red-50 text-red-700 ring-red-600/20" },
  medium: { label: "متوسطة", class: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  normal: { label: "عادية", class: "bg-slate-100 text-slate-600 ring-slate-500/20" },
};

const STATUS_BADGE: Record<string, { label: string; class: string }> = {
  completed: { label: "أُنجزت", class: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  in_progress: { label: "قيد الإنجاز", class: "bg-blue-50 text-blue-700 ring-blue-600/20" },
  overdue: { label: "متأخرة", class: "bg-red-50 text-red-700 ring-red-600/20" },
  not_started: { label: "لم تبدأ", class: "bg-slate-100 text-slate-600 ring-slate-500/20" },
};

// ——————————————————————————————————————————————
// Component
// ——————————————————————————————————————————————

export const GoalTasksModal: React.FC<GoalTasksModalProps> = ({
  open,
  onClose,
  goals,
  currentGoalIndex,
  onChangeGoalIndex,
  onFinish,
  onTasksChange,
  members,
  defaultCurrency = "SAR",
}) => {
  const [showModal, setShowModal] = useState(false);
  const [showInlineForm, setShowInlineForm] = useState(false);
  const [inlineSaving, setInlineSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineTitle, setInlineTitle] = useState("");
  const [inlineWeight, setInlineWeight] = useState("");
  const [inlinePriority, setInlinePriority] = useState<"normal" | "medium" | "high">("medium");
  const [inlineDueDate, setInlineDueDate] = useState("");
  const [inlineAssignee, setInlineAssignee] = useState("");
  const [inlineFollower, setInlineFollower] = useState("");
  const [inlineCost, setInlineCost] = useState("");
  const [inlineCurrency, setInlineCurrency] = useState(defaultCurrency);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showBudgetBreakdown, setShowBudgetBreakdown] = useState(false);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const addTaskBtnRef = useRef<HTMLButtonElement>(null);

  const totalGoals = goals.length;
  const safeIndex = totalGoals > 0 ? Math.max(0, Math.min(currentGoalIndex, totalGoals - 1)) : 0;
  const currentGoal = goals[safeIndex];
  const goalId = currentGoal?.goalId || "";
  const goalIndex = currentGoal?.goalIndex || safeIndex + 1;
  const goalText = currentGoal?.goalText || "";
  const tasks = currentGoal?.tasks || [];

  const isLastGoal = safeIndex === totalGoals - 1;
  const hasCurrentGoalTasks = tasks.length > 0;
  const incompleteGoalsCount = goals.filter((g) => g.tasks.length === 0).length;
  const completedGoalsCount = goals.filter((g) => g.tasks.length > 0).length;

  const weightSum = tasks.reduce((s, t) => s + (t.weight ?? 0), 0);
  const goalProgress = tasks.length > 0
    ? weightSum > 0
      ? Math.round(tasks.reduce((s, t) => s + (t.weight ?? 0) * t.progress, 0) / weightSum)
      : Math.round(tasks.reduce((s, t) => s + t.progress, 0) / tasks.length)
    : 0;
  const totalCost = tasks.reduce((s, t) => s + (t.cost ?? 0), 0);

  const resetInlineForm = useCallback(() => {
    setInlineTitle("");
    setInlineWeight("");
    setInlinePriority("medium");
    setInlineDueDate("");
    setInlineAssignee("");
    setInlineFollower("");
    setInlineCost("");
    setInlineCurrency(defaultCurrency);
    setInlineError(null);
  }, [defaultCurrency]);

  const openInlineAddForm = useCallback(() => {
    setEditingTask(null);
    resetInlineForm();
    const remaining = Math.max(0, 100 - weightSum);
    setInlineWeight(remaining > 0 ? String(remaining) : "");
    setShowInlineForm(true);
  }, [resetInlineForm, weightSum]);

  const handleInlineSubmit = useCallback(
    async (e: React.FormEvent, addAnother = false) => {
      e.preventDefault();
      if (!goalId) return;
      const trimmedTitle = inlineTitle.trim();
      if (!trimmedTitle) {
        setInlineError("عنوان المهمة مطلوب.");
        return;
      }
      const parsedWeight = inlineWeight.trim() === "" ? 0 : Number(inlineWeight);
      if (Number.isNaN(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
        setInlineError("الوزن يجب أن يكون بين 0 و 100%.");
        return;
      }
      const maxAllowed = Math.max(0, 100 - weightSum);
      if (parsedWeight > maxAllowed) {
        setInlineError(`الوزن المتاح لهذا الهدف هو ${ar(maxAllowed)}% فقط.`);
        return;
      }
      const parsedCost = inlineCost.trim() === "" ? null : Number(inlineCost);
      if (parsedCost !== null && (Number.isNaN(parsedCost) || parsedCost < 0)) {
        setInlineError("تكلفة المهمة يجب أن تكون رقماً موجباً.");
        return;
      }

      setInlineSaving(true);
      setInlineError(null);
      try {
        await api.post(
          `/swot-tasks/${goalId}`,
          {
            goalIndex,
            title: trimmedTitle,
            weight: parsedWeight,
            priority: inlinePriority,
            dueDate: inlineDueDate || undefined,
            assignee: inlineAssignee || undefined,
            follower: inlineFollower || undefined,
            cost: parsedCost,
            currency: inlineCurrency || defaultCurrency,
            status: "not_started",
            progress: 0,
          },
          { skipToast: true }
        );
        toast.success("تم إضافة المهمة بنجاح.");
        await onTasksChange();
        if (addAnother) {
          resetInlineForm();
        } else {
          resetInlineForm();
          setShowInlineForm(false);
        }
      } catch (err: any) {
        const message =
          err?.response?.data?.message ||
          err?.response?.data?.error?.message ||
          "تعذّر حفظ المهمة.";
        setInlineError(message);
        toast.error(message);
      } finally {
        setInlineSaving(false);
      }
    },
    [
      goalId,
      goalIndex,
      inlineTitle,
      inlineWeight,
      inlinePriority,
      inlineDueDate,
      inlineAssignee,
      inlineFollower,
      inlineCost,
      inlineCurrency,
      defaultCurrency,
      weightSum,
      onTasksChange,
      resetInlineForm,
    ]
  );

  // إعلان قارئ الشاشة وفتح نموذج إضافة المهمة فوراً عند فتح هدف بلا مهام
  useEffect(() => {
    if (!open || !currentGoal) return;
    setLiveAnnouncement(
      `الهدف ${ar(safeIndex + 1)} من ${ar(totalGoals)}: ${currentGoal.goalText}`
    );
    setShowBudgetBreakdown(false);
    resetInlineForm();
    if (currentGoal.tasks.length === 0) {
      setInlineWeight("100");
      setShowInlineForm(true);
      return;
    }
    setShowInlineForm(false);
    if (!showModal) {
      const timer = setTimeout(() => {
        addTaskBtnRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, safeIndex, totalGoals, currentGoal?.goalId, showModal, resetInlineForm]);

  const handleRequestClose = useCallback(() => {
    if (incompleteGoalsCount > 0) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  }, [incompleteGoalsCount, onClose]);

  // إغلاق بمفتاح Esc مع التأكيد عند وجود أهداف بلا مهام
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showModal || deletingTask || showCloseConfirm) return;
      e.preventDefault();
      handleRequestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, showModal, deletingTask, showCloseConfirm, handleRequestClose]);

  const handleSaveTask = useCallback(
    async (data: TaskFormData | TaskFormData[], addAnother: boolean) => {
      if (!goalId) return;
      try {
        if (Array.isArray(data)) {
          let createdCount = 0;
          try {
            for (const d of data) {
              await api.post(`/swot-tasks/${goalId}`, { ...d, goalIndex }, { skipToast: true });
              createdCount += 1;
            }
          } catch (batchErr) {
            if (createdCount > 0) {
              await onTasksChange();
            }
            throw batchErr;
          }
          toast.success(`تم إضافة ${ar(data.length)} مهام بنجاح.`);
        } else if (editingTask) {
          await api.put(`/swot-tasks/${editingTask.id}`, data, { skipToast: true });
          toast.success("تم تعديل المهمة بنجاح.");
        } else {
          await api.post(`/swot-tasks/${goalId}`, { ...data, goalIndex }, { skipToast: true });
          toast.success("تم إضافة المهمة بنجاح.");
        }
        await onTasksChange();
        if (!addAnother) {
          setShowModal(false);
          setEditingTask(null);
        }
      } catch (err: any) {
        const message = err?.response?.data?.message || err?.response?.data?.error?.message || "تعذّر حفظ المهمة.";
        toast.error(message);
        throw err;
      }
    },
    [editingTask, goalId, goalIndex, onTasksChange]
  );

  const handleDelete = useCallback(async () => {
    if (!deletingTask) return;
    setIsDeleting(true);
    try {
      await api.delete(`/swot-tasks/${deletingTask.id}`, { skipToast: true });
      toast.success("تم حذف المهمة.");
      await onTasksChange();
    } catch {
      toast.error("تعذّر حذف المهمة.");
    } finally {
      setIsDeleting(false);
      setDeletingTask(null);
    }
  }, [deletingTask, onTasksChange]);

  const handleDuplicate = useCallback(async (taskId: string) => {
    try {
      await api.post(`/swot-tasks/${taskId}/duplicate`, {}, { skipToast: true });
      toast.success("تم تكرار المهمة.");
      await onTasksChange();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "تعذّر تكرار المهمة.");
    }
  }, [onTasksChange]);

  const handleQuickStatusUpdate = useCallback(async (taskId: string, status: string, progress: number) => {
    try {
      await api.patch(`/swot-tasks/${taskId}/status`, { status, progress }, { skipToast: true });
      await onTasksChange();
    } catch {
      toast.error("تعذّر تحديث الحالة.");
    }
  }, [onTasksChange]);

  const currentWeightForModal = editingTask
    ? weightSum - editingTask.weight
    : weightSum;

  const nextTaskIndex = tasks.length > 0
    ? Math.max(...tasks.map((t) => t.taskIndex)) + 1
    : 1;

  if (!open || !currentGoal) return null;

  return (
    <>
      <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-2 sm:p-4" dir="rtl">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>
        <div className="absolute inset-0 bg-slate-900/15" onClick={handleRequestClose} />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إدارة المهام التنفيذية للهدف"
          className={clsx(
            "relative w-full bg-white rounded-2xl border border-slate-200/90 shadow-[0_20px_55px_-15px_rgba(15,23,42,0.22)] flex flex-col max-h-[86vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150 transition-[max-width]",
            tasks.length > 0 ? "max-w-3xl" : "max-w-[540px]"
          )}
        >
          {/* Compact Top Bar: Stepper + Title + Close */}
          <div
            key={`header-${goalId}`}
            className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70 shrink-0 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold shrink-0">
                  الهدف {ar(safeIndex + 1)}/{ar(totalGoals)}
                </span>
                {totalGoals > 1 && (
                  <div className="hidden sm:flex items-center gap-1 overflow-x-auto max-w-full">
                    {goals.map((g, idx) => {
                      const isCurrent = idx === safeIndex;
                      const isCompleted = g.tasks.length > 0;
                      return (
                        <React.Fragment key={g.goalId || idx}>
                          <button
                            type="button"
                            onClick={() => onChangeGoalIndex(idx)}
                            aria-label={`الانتقال إلى الهدف ${ar(idx + 1)}`}
                            aria-current={isCurrent ? "step" : undefined}
                            className={clsx(
                              "w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center transition-all shrink-0",
                              isCurrent
                                ? "bg-[#1A4BE6] text-white ring-2 ring-indigo-100"
                                : isCompleted
                                ? "bg-emerald-500 text-white hover:bg-emerald-600"
                                : "bg-slate-200/80 text-slate-600 hover:bg-slate-300/80"
                            )}
                          >
                            {isCompleted && !isCurrent ? <Check className="w-2.5 h-2.5" /> : ar(idx + 1)}
                          </button>
                          {idx < totalGoals - 1 && (
                            <div className={clsx("w-2.5 h-0.5 rounded-full shrink-0", isCompleted ? "bg-emerald-400" : "bg-slate-200")} />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleRequestClose}
                aria-label="إغلاق"
                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-lg transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-white border border-slate-200/80 px-2.5 py-1.5 rounded-lg relative overflow-hidden">
              <div className="absolute top-0 right-0 w-1 h-full bg-indigo-500" />
              <p className="text-xs sm:text-[13px] leading-snug text-slate-800 font-bold pr-2 line-clamp-2">
                {goalText}
              </p>
            </div>
          </div>

          {/* Modal Body */}
          <div
            key={`body-${goalId}`}
            className="p-3 overflow-y-auto flex-1 space-y-3"
          >
            {tasks.length === 0 && !showInlineForm ? (
              <div className="flex flex-col items-center justify-center px-6 py-8 bg-slate-50/50 border border-dashed border-slate-200 rounded-xl text-center">
                <div className="w-12 h-12 rounded-full bg-indigo-50 flex items-center justify-center mb-3">
                  <ClipboardList className="w-6 h-6 text-indigo-500" />
                </div>
                <h4 className="text-base font-bold text-slate-800 mb-1.5">لا توجد مهام لهذا الهدف</h4>
                <p className="text-xs sm:text-sm text-slate-500 mb-5 max-w-sm">قسّم هدفك إلى مهام تنفيذية صغيرة قابلة للقياس لتحقيق الهدف بنجاح.</p>
                <button
                  ref={addTaskBtnRef}
                  type="button"
                  onClick={openInlineAddForm}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1A4BE6] hover:bg-[#143BB8] text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  إضافة أول مهمة
                </button>
              </div>
            ) : (
                <div className="flex flex-col gap-6">
                  {/* Tasks Table Wrapper (يبقى ظاهراً مع النموذج الداخلي) */}
                  {tasks.length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                    <div className="overflow-x-auto pb-2 -mx-1 px-1">
                      <table className="w-full text-right border-separate border-spacing-y-1.5 min-w-[900px]">
                        <thead>
                          <tr>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-16">رقم</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">عنوان المهمة</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-16">الوزن</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider w-24">المسؤول</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider w-24">المتابعة</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-24">تاريخ الإنجاز</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-16">الأهمية</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-20">الحالة</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-28">الإنجاز</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-24">التكلفة</th>
                            <th className="px-3 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider text-center w-24">إجراءات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tasks.map((task) => {
                            const pBadge = PRIORITY_BADGE[task.priority] || PRIORITY_BADGE.normal;
                            const sBadge = STATUS_BADGE[task.status] || STATUS_BADGE.not_started;

                            return (
                              <tr key={task.id} className="group bg-white hover:bg-blue-50/30 shadow-[0_1px_4px_-2px_rgba(0,0,0,0.06)] hover:shadow-md ring-1 ring-slate-200/50 hover:ring-indigo-200 transition-all duration-200">
                                <td className="px-3 py-3 text-center rounded-r-xl">
                                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-slate-50 text-slate-500 text-[11px] font-bold ring-1 ring-slate-200/50">
                                    {ar(task.goalIndex)}.{ar(task.taskIndex)}
                                  </span>
                                </td>
                                <td className="px-3 py-3">
                                  <span className="text-[13px] font-semibold text-slate-800 leading-relaxed">{task.title}</span>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <span className="text-[12px] font-bold text-indigo-600">
                                    {task.weight !== null && task.weight !== undefined ? `${ar(task.weight)}%` : '—'}
                                  </span>
                                </td>
                                <td className="px-3 py-3">
                                  <span className="text-[12px] text-slate-600 font-medium">{task.assignee}</span>
                                </td>
                                <td className="px-3 py-3">
                                  <span className="text-[12px] text-slate-500">{task.follower || '—'}</span>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <span className="text-[12px] text-slate-600 font-medium whitespace-nowrap">
                                    {formatDate(task.dueDate, { year: "numeric", month: "short", day: "numeric" })}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <span className={clsx("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ring-1 ring-inset whitespace-nowrap", pBadge.class)}>
                                    {pBadge.label}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextMap: Record<string, { status: string; progress: number }> = {
                                        not_started: { status: "in_progress", progress: task.progress || 10 },
                                        in_progress: { status: "completed", progress: 100 },
                                        overdue: { status: "completed", progress: 100 },
                                        completed: { status: "not_started", progress: 0 },
                                      };
                                      const next = nextMap[task.status] || nextMap.not_started;
                                      handleQuickStatusUpdate(task.id, next.status, next.progress);
                                    }}
                                    className="group/status"
                                    title="انقر للتبديل"
                                  >
                                    <span className={clsx("inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ring-1 ring-inset whitespace-nowrap cursor-pointer hover:opacity-80 transition-opacity", sBadge.class)}>
                                      {sBadge.label}
                                    </span>
                                  </button>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <div className="flex items-center gap-1.5 justify-center">
                                    <div className="w-14 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                      <div
                                        className={clsx("h-full rounded-full transition-all duration-500", task.progress >= 100 ? "bg-emerald-500" : task.progress > 50 ? "bg-blue-500" : task.progress > 0 ? "bg-amber-500" : "bg-slate-300")}
                                        style={{ width: `${task.progress}%` }}
                                      />
                                    </div>
                                    <span className="text-[11px] font-bold text-slate-500 min-w-[28px]">{ar(task.progress)}%</span>
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span className="text-[12px] text-slate-600 font-medium whitespace-nowrap">
                                      {task.cost !== null && task.cost !== undefined ? formatCurrency(task.cost, task.currency || defaultCurrency) : '—'}
                                    </span>
                                    {task.budgetDistribution && (task.cost ?? 0) > 0 && (
                                      <div className="flex gap-0.5 items-end h-3" title="تم توزيع الميزانية على الأشهر">
                                        {task.budgetDistribution.monthly.map((v, i) => {
                                          const maxVal = Math.max(...task.budgetDistribution!.monthly);
                                          const pct = maxVal > 0 ? Math.round((v / maxVal) * 100) : 0;
                                          return (
                                            <div
                                              key={i}
                                              className={clsx(
                                                "w-[3px] rounded-sm transition-all",
                                                pct > 0 ? "bg-violet-500" : "bg-slate-200"
                                              )}
                                              style={{ height: `${Math.max(pct * 0.12, pct > 0 ? 2 : 1)}px` }}
                                            />
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-center rounded-l-xl">
                                  <div className="flex items-center justify-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button
                                      type="button"
                                      onClick={() => { setEditingTask(task); setShowModal(true); }}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                                      title="تعديل"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDuplicate(task.id)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                                      title="تكرار"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingTask(task)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                      title="حذف"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>

                        {/* Summary row */}
                        <tfoot>
                          <tr className="bg-gradient-to-l from-indigo-50/80 to-white border-t-2 border-indigo-100/50 shadow-[0_-2px_10px_-4px_rgba(26, 75, 230,0.15)] relative z-10">
                            <td colSpan={2} className="px-3 py-4 rounded-r-xl">
                              <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-md bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                                  <Sigma className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[13px] font-black text-indigo-900 tracking-wide">الإجمالي الكلي</span>
                              </div>
                            </td>
                            <td className="px-3 py-4 text-center">
                              <span className={clsx("text-[13px] font-black px-2 py-1 rounded-md", weightSum === 100 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800")}>
                                {ar(weightSum)}%
                              </span>
                            </td>
                            <td colSpan={5} className="px-3 py-4" />
                            <td className="px-3 py-4 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <div className="w-16 h-2 bg-indigo-100/50 rounded-full overflow-hidden shadow-inner">
                                  <div
                                    className={clsx("h-full rounded-full transition-all duration-700", goalProgress >= 100 ? "bg-emerald-500" : goalProgress > 50 ? "bg-indigo-500" : "bg-indigo-400")}
                                    style={{ width: `${goalProgress}%` }}
                                  />
                                </div>
                                <span className="text-[11px] font-bold text-indigo-700">{ar(goalProgress)}%</span>
                              </div>
                            </td>
                            <td className="px-3 py-4 text-center relative group/total">
                              <div className="inline-flex flex-col items-center justify-center px-3 py-1.5 rounded-lg bg-indigo-100/60 ring-1 ring-indigo-200/50 shadow-sm transition-all hover:bg-indigo-100 hover:ring-indigo-300 hover:scale-105 cursor-default">
                                <span className="text-[13px] font-black text-indigo-800 tracking-tight">{formatCurrency(totalCost, tasks[0]?.currency || defaultCurrency)}</span>
                              </div>
                            </td>
                            <td className="px-3 py-4 rounded-l-xl" />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                  )}

                  {/* ── نموذج إضافة مهمة أنيق ومدمج بارتفاع أصغر ── */}
                  {showInlineForm && (
                    <form
                      onSubmit={(e) => handleInlineSubmit(e, false)}
                      className="rounded-xl border border-slate-200/90 bg-white p-3 space-y-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                    >
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                        <div className="flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-md bg-brand-blue-light text-brand-blue flex items-center justify-center shrink-0">
                            <Plus className="w-3 h-3" />
                          </span>
                          <h5 className="text-xs font-bold text-slate-800">
                            إضافة مهمة جديدة
                          </h5>
                        </div>
                        {tasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowInlineForm(false);
                              resetInlineForm();
                            }}
                            aria-label="إغلاق النموذج"
                            className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* عنوان المهمة */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          عنوان المهمة <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          autoFocus
                          value={inlineTitle}
                          onChange={(e) => {
                            setInlineTitle(e.target.value);
                            if (inlineError) setInlineError(null);
                          }}
                          placeholder="مثال: إعداد دراسة الموردين ومقارنة العروض..."
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                        />
                      </div>

                      {/* الأهمية (أزرار اختيار أنيقة) */}
                      <div>
                        <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 mb-1">
                          <Flag className="w-3 h-3 text-slate-400" />
                          الأهمية
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            { value: "normal", label: "عادية", active: "border-emerald-400 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100", dot: "bg-emerald-500" },
                            { value: "medium", label: "مهمة", active: "border-amber-400 bg-amber-50 text-amber-700 ring-1 ring-amber-100", dot: "bg-amber-500" },
                            { value: "high", label: "عاجلة", active: "border-rose-400 bg-rose-50 text-rose-700 ring-1 ring-rose-100", dot: "bg-rose-500" },
                          ] as const).map((opt) => {
                            const selected = inlinePriority === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setInlinePriority(opt.value)}
                                className={clsx(
                                  "flex items-center justify-center gap-1.5 py-1.5 rounded-lg border text-xs font-bold transition-all",
                                  selected
                                    ? opt.active
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                                )}
                              >
                                <span className={clsx("w-1.5 h-1.5 rounded-full shrink-0", opt.dot)} />
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* شبكة مدمجة 2 أعمدة */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {/* الوزن + شريط تقدم */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                              <Percent className="w-3 h-3 text-slate-400" />
                              الوزن النسبي
                            </label>
                            <span className="text-[10px] font-semibold text-indigo-600">
                              المتاح {ar(Math.max(0, 100 - weightSum))}%
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, 100 - weightSum)}
                            value={inlineWeight}
                            onChange={(e) => {
                              setInlineWeight(e.target.value);
                              if (inlineError) setInlineError(null);
                            }}
                            placeholder={String(Math.max(0, 100 - weightSum))}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-[13px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                          />
                          <div className="mt-1 h-1 w-full rounded-full bg-slate-100 overflow-hidden flex">
                            <div
                              className="h-full bg-emerald-500 transition-all"
                              style={{ width: `${Math.min(100, weightSum)}%` }}
                            />
                            <div
                              className="h-full bg-indigo-500 transition-all"
                              style={{
                                width: `${Math.min(
                                  Math.max(0, 100 - weightSum),
                                  Math.max(0, Number(inlineWeight) || 0)
                                )}%`,
                              }}
                            />
                          </div>
                        </div>

                        {/* تاريخ الإنجاز */}
                        <div>
                          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 mb-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            تاريخ الإنجاز
                          </label>
                          <input
                            type="date"
                            value={inlineDueDate}
                            onChange={(e) => setInlineDueDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-[13px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                          />
                        </div>

                        {/* المسؤول */}
                        <div>
                          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 mb-1">
                            <User className="w-3 h-3 text-slate-400" />
                            المسؤول
                          </label>
                          <select
                            value={inlineAssignee}
                            onChange={(e) => setInlineAssignee(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-[13px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                          >
                            <option value="">غير محدد</option>
                            {members.map((m) => (
                              <option key={m.id} value={m.name || m.email}>
                                {m.name || m.email}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* المتابع */}
                        <div>
                          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 mb-1">
                            <Eye className="w-3 h-3 text-slate-400" />
                            المتابع
                          </label>
                          <select
                            value={inlineFollower}
                            onChange={(e) => setInlineFollower(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-[13px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                          >
                            <option value="">غير محدد</option>
                            {members.map((m) => (
                              <option key={m.id} value={m.name || m.email}>
                                {m.name || m.email}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* تكلفة المهمة */}
                        <div className="sm:col-span-2">
                          <label className="flex items-center gap-1 text-[11px] font-bold text-slate-700 mb-1">
                            <DollarSign className="w-3 h-3 text-slate-400" />
                            تكلفة المهمة
                            <span className="text-[10px] font-normal text-slate-400">(اختياري)</span>
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={inlineCost}
                              onChange={(e) => setInlineCost(e.target.value)}
                              placeholder="0.00"
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-[13px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                            />
                            <select
                              aria-label="العملة"
                              value={inlineCurrency}
                              onChange={(e) => setInlineCurrency(e.target.value)}
                              className="w-24 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50/40 focus:bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-blue-light focus:border-brand-blue transition-all"
                            >
                              <option value="SAR">ر.س</option>
                              <option value="AED">د.إ</option>
                              <option value="USD">$</option>
                              <option value="EUR">€</option>
                              <option value="KWD">د.ك</option>
                              <option value="QAR">ر.ق</option>
                              <option value="BHD">د.ب</option>
                              <option value="OMR">ر.ع</option>
                              <option value="EGP">ج.م</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      {inlineError && (
                        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{inlineError}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setShowInlineForm(false);
                            resetInlineForm();
                          }}
                          disabled={inlineSaving}
                          className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                          إلغاء
                        </button>
                        {weightSum < 100 && (
                          <button
                            type="button"
                            disabled={inlineSaving}
                            onClick={(e) => handleInlineSubmit(e, true)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-xs font-bold transition-colors disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>حفظ وإضافة أخرى</span>
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={inlineSaving}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#1A4BE6] hover:bg-[#143BB8] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
                        >
                          {inlineSaving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          <span>حفظ المهمة</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* ── Budget Distribution Breakdown Panel ── */}
                  {tasks.some(t => (t.cost ?? 0) > 0) && (
                    <div className="border border-violet-200 rounded-xl overflow-hidden bg-white shadow-sm">
                      {/* Header */}
                      <button
                        type="button"
                        onClick={() => setShowBudgetBreakdown(p => !p)}
                        className="w-full flex items-center gap-3 px-4 py-3 bg-gradient-to-l from-violet-50 to-white hover:from-violet-100 transition-all"
                      >
                        <div className="w-7 h-7 rounded-lg bg-violet-100 flex items-center justify-center shrink-0">
                          <BarChart2 className="w-4 h-4 text-violet-600" />
                        </div>
                        <div className="text-right">
                          <span className="text-sm font-bold text-violet-800">توزيع الميزانية الشهري للمهام</span>
                          <p className="text-[11px] text-slate-500">
                            {tasks.filter(t => (t.cost ?? 0) > 0).length} مهمة لها تكلفة مالية
                          </p>
                        </div>
                        <ChevronDown
                          className={clsx("w-4 h-4 text-violet-500 mr-auto transition-transform duration-200", showBudgetBreakdown && "rotate-180")}
                        />
                      </button>

                      {showBudgetBreakdown && (
                        <div className="p-4 space-y-5 border-t border-violet-100">

                          {/* التوزيع الإجمالي لكل الأشهر */}
                          {(() => {
                            const monthNames = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
                            const tasksWithDist = tasks.filter(t => t.budgetDistribution && (t.cost ?? 0) > 0);
                            const totalByMonth = Array(12).fill(0).map((_, i) =>
                              tasksWithDist.reduce((sum, t) => sum + (t.budgetDistribution?.monthly[i] ?? 0), 0)
                            );
                            const maxMonthVal = Math.max(...totalByMonth);
                            const currency = tasks[0]?.currency || defaultCurrency;

                            return (
                              <div>
                                <div className="flex items-center gap-2 mb-3">
                                  <TrendingUp className="w-3.5 h-3.5 text-violet-600" />
                                  <span className="text-xs font-bold text-slate-600">الإنفاق الشهري الإجمالي (للمهام ذات التوزيع)</span>
                                </div>
                                <div className="grid grid-cols-12 gap-1 items-end h-20">
                                  {totalByMonth.map((val, i) => {
                                    const pct = maxMonthVal > 0 ? (val / maxMonthVal) * 100 : 0;
                                    return (
                                      <div key={i} className="flex flex-col items-center gap-1 group/totalbar relative">
                                        <div className="w-full flex items-end justify-center" style={{ height: "56px" }}>
                                          <div
                                            className={clsx(
                                              "w-full rounded-t-md transition-all duration-500 cursor-pointer",
                                              pct > 0 ? "bg-gradient-to-t from-violet-600 to-violet-400 hover:opacity-80" : "bg-slate-100"
                                            )}
                                            style={{ height: `${Math.max(pct, pct > 0 ? 4 : 0)}%` }}
                                          />
                                        </div>
                                        {/* Premium Tooltip */}
                                        {pct > 0 && (
                                          <div className="absolute bottom-[60px] left-1/2 -translate-x-1/2 z-20 hidden group-hover/totalbar:flex flex-col items-center pointer-events-none opacity-0 group-hover/totalbar:opacity-100 transition-opacity duration-200">
                                            <div className="bg-slate-900/95 backdrop-blur-md shadow-xl border border-white/10 text-white px-3 py-2 rounded-lg flex items-center gap-2 whitespace-nowrap">
                                              <span className="text-[10px] text-slate-300 font-medium">{monthNames[i]}</span>
                                              <div className="w-px h-3 bg-white/20" />
                                              <span className="text-xs font-black">{formatCurrency(val, currency)}</span>
                                            </div>
                                            <div className="w-2.5 h-2.5 bg-slate-900/95 border-r border-b border-white/10 rotate-45 -mt-1.5" />
                                          </div>
                                        )}
                                        <span className="text-[10px] font-bold text-slate-400 leading-none truncate w-full text-center" title={monthNames[i]}>{monthNames[i]}</span>
                                      </div>
                                    );
                                  })}
                                </div>
                                <div className="flex justify-between mt-2 text-[10px] text-slate-400 font-medium">
                                  <span>الإجمالي المُوزّع: <span className="text-violet-700 font-bold">{formatCurrency(totalByMonth.reduce((a,b)=>a+b,0), currency)}</span></span>
                                  <span>أعلى شهر: <span className="font-bold text-slate-600">{formatCurrency(maxMonthVal, currency)}</span></span>
                                </div>
                              </div>
                            );
                          })()}

                          {/* توزيع كل مهمة منفردة */}
                          <div className="space-y-3">
                            <div className="flex items-center gap-2">
                              <BarChart2 className="w-3.5 h-3.5 text-slate-500" />
                              <span className="text-xs font-bold text-slate-600">تفصيل التوزيع لكل مهمة</span>
                            </div>
                            {tasks.filter(t => t.cost > 0).map(task => {
                              const monthNames = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
                              const hasDist = !!task.budgetDistribution;
                              const dist = task.budgetDistribution;
                              const maxVal = hasDist ? Math.max(...dist!.monthly) : 0;
                              const modeLabel = !hasDist ? "غير مُحدد" : dist!.mode === "lump" ? "دفعة واحدة" : dist!.mode === "monthly" ? "شهري" : "مخصص";
                              const activeMonths = hasDist ? dist!.monthly.filter(v => v > 0).length : 0;

                              return (
                                <div key={task.id} className={clsx("rounded-xl border p-3", hasDist ? "bg-slate-50 border-slate-200" : "bg-amber-50/50 border-amber-200")}>
                                  {/* Task Header */}
                                  <div className="flex items-center justify-between mb-2.5">
                                    <div className="flex items-center gap-2">
                                      <span className={clsx("inline-flex items-center justify-center w-6 h-6 rounded-lg text-[10px] font-bold", hasDist ? "bg-violet-100 text-violet-700" : "bg-amber-100 text-amber-700")}>
                                        {task.goalIndex}.{task.taskIndex}
                                      </span>
                                      <span className="text-[12px] font-bold text-slate-800">{task.title}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-full", hasDist ? "bg-violet-100 text-violet-700" : "bg-amber-100 text-amber-700")}>{modeLabel}</span>
                                      {hasDist && <span className="text-[10px] text-slate-500 font-medium">{activeMonths} شهر</span>}
                                      <span className="text-[11px] font-bold text-slate-700">{formatCurrency(task.cost, task.currency)}</span>
                                    </div>
                                  </div>

                                  {hasDist ? (
                                    <>
                                      {/* Mini bar chart per task */}
                                      <div className="grid grid-cols-12 gap-0.5 items-end" style={{ height: "36px" }}>
                                        {dist!.monthly.map((val, i) => {
                                          const pct = maxVal > 0 ? (val / maxVal) * 100 : 0;
                                          return (
                                            <div key={i} className="relative flex flex-col items-center group/bar">
                                              <div
                                                className={clsx(
                                                  "w-full rounded-t-sm transition-all",
                                                  pct > 0 ? "bg-violet-500 hover:bg-violet-600" : "bg-slate-200"
                                                )}
                                                style={{ height: `${Math.max(pct * 0.36, pct > 0 ? 3 : 1)}px` }}
                                              />
                                              {/* Tooltip */}
                                              {pct > 0 && (
                                                <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 z-20 hidden group-hover/bar:flex flex-col items-center pointer-events-none opacity-0 group-hover/bar:opacity-100 transition-opacity duration-200">
                                                  <div className="bg-slate-900/95 backdrop-blur-md shadow-xl border border-white/10 text-white px-2.5 py-1.5 rounded-lg flex items-center gap-2 whitespace-nowrap">
                                                    <span className="text-[9px] text-slate-300 font-medium">{monthNames[i]}</span>
                                                    <div className="w-px h-2.5 bg-white/20" />
                                                    <span className="text-[11px] font-black">{formatCurrency(val, task.currency)}</span>
                                                  </div>
                                                  <div className="w-2 h-2 bg-slate-900/95 border-r border-b border-white/10 rotate-45 -mt-1" />
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>

                                      {/* Month labels */}
                                      <div className="grid grid-cols-12 gap-0.5 mt-1">
                                        {monthNames.map((m, i) => (
                                          <div key={i} className="text-center overflow-hidden">
                                            <span className={clsx(
                                              "text-[9px] font-bold truncate block w-full",
                                              dist!.monthly[i] > 0 ? "text-violet-600" : "text-slate-300"
                                            )} title={m}>{m}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </>
                                  ) : (
                                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-amber-200">
                                      <span className="text-[11px] text-amber-700 font-medium">هذه المهمة ليس لها توزيع شهري حتى الآن.</span>
                                      <button 
                                        type="button" 
                                        onClick={() => { setEditingTask(task); setShowModal(true); }}
                                        className="text-[10px] font-bold text-amber-700 bg-amber-100 hover:bg-amber-200 px-2 py-1 rounded-md transition-colors"
                                      >
                                        تعديل لإضافة التوزيع
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {tasks.length > 0 && (
                    <div className="flex items-center justify-between">
                      {/* Weight indicator */}
                      {weightSum !== 100 ? (
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-xs font-bold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          مجموع الأوزان: {ar(weightSum)}% — متبقٍّ {ar(100 - weightSum)}% لإكمال 100%.
                        </div>
                      ) : (
                        <div />
                      )}

                      {weightSum < 100 && !showInlineForm && (
                        <button
                          ref={addTaskBtnRef}
                          type="button"
                          onClick={openInlineAddForm}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1A4BE6] hover:bg-[#143BB8] text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة مهمة جديدة
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

          {/* Modal Footer (مدمج) */}
          <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRequestClose}
                className="px-3.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg shadow-2xs transition-colors"
              >
                حفظ وإنهاء
              </button>

              {totalGoals > 1 && (
                <button
                  type="button"
                  onClick={() => onChangeGoalIndex(safeIndex - 1)}
                  disabled={safeIndex === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 text-xs font-bold rounded-lg shadow-2xs transition-colors"
                >
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  <span>السابق</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 justify-end">
              {isLastGoal ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onFinish) onFinish();
                    else onClose();
                  }}
                  disabled={!hasCurrentGoalTasks}
                  title={!hasCurrentGoalTasks ? "أضف مهمة واحدة على الأقل للهدف الحالي للمتابعة" : undefined}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>إنهاء</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onChangeGoalIndex(safeIndex + 1)}
                  disabled={!hasCurrentGoalTasks}
                  title={!hasCurrentGoalTasks ? "أضف مهمة واحدة على الأقل للهدف الحالي للمتابعة" : undefined}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-1.5 bg-[#1A4BE6] hover:bg-[#143BB8] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
                >
                  <span>إضافة مهام للهدف التالي</span>
                  <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showModal && (
        <TaskFormModal
          open={showModal}
          onClose={() => {
            setShowModal(false);
            setEditingTask(null);
          }}
          onSave={handleSaveTask}
          isEdit={Boolean(editingTask)}
          mode={editingTask ? "edit" : "add"}
          currentWeightSum={currentWeightForModal}
          initialData={editingTask || undefined}
          members={members}
          goalText={goalText}
          defaultCurrency={defaultCurrency}
          taskIndex={editingTask ? editingTask.taskIndex : nextTaskIndex}
          goalIndex={goalIndex}
        />
      )}

      <ConfirmDialog
        open={!!deletingTask}
        onCancel={() => setDeletingTask(null)}
        onConfirm={handleDelete}
        title="حذف المهمة"
        message="هل أنت متأكد من رغبتك في حذف هذه المهمة؟ لا يمكن التراجع عن هذا الإجراء."
        confirmLabel="حذف المهمة"
        variant="danger"
        primaryAction="cancel"
      />

      <ConfirmDialog
        open={showCloseConfirm}
        onCancel={() => setShowCloseConfirm(false)}
        onConfirm={() => {
          setShowCloseConfirm(false);
          onClose();
        }}
        title="إغلاق نافذة المهام"
        message={
          <>
            لم تُضف مهام لـ{" "}
            <span className="inline-flex items-center justify-center px-2 py-0.5 mx-0.5 rounded-md bg-amber-100/80 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 font-bold text-sm">
              {ar(incompleteGoalsCount)}
            </span>{" "}
            أهداف. يمكنك المتابعة الآن أو إضافتها لاحقًا.
          </>
        }
        subMessage="يمكنك توليد الخطة في أي وقت وإضافة المهام لاحقًا من صفحة الأهداف أو الخطة."
        confirmLabel="حفظ وإغلاق"
        cancelLabel="متابعة الإضافة"
        variant="warning"
        primaryAction="cancel"
      />
    </>
  );
};

export const TasksAccordion: React.FC<TasksAccordionProps> = ({
  goalId,
  goalIndex,
  goalText,
  tasks,
  onTasksChange,
  members,
  defaultCurrency = "SAR",
  onOpen,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (onOpen) onOpen();
          else setIsOpen(true);
        }}
        className="relative inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-sm font-bold rounded-xl transition-all shadow-sm group"
      >
        <ClipboardList className="w-4 h-4 text-indigo-500" />
        {tasks.length > 0 ? "إدارة المهام" : "إضافة مهام"}
        {tasks.length > 0 && (
          <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white ring-2 ring-white shadow-sm">
            {ar(tasks.length)}
          </span>
        )}
      </button>

      {!onOpen && (
        <GoalTasksModal
          open={isOpen}
          onClose={() => setIsOpen(false)}
          goals={[{ goalId, goalIndex, goalText, tasks }]}
          currentGoalIndex={0}
          onChangeGoalIndex={() => {}}
          onTasksChange={onTasksChange}
          members={members}
          defaultCurrency={defaultCurrency}
        />
      )}
    </>
  );
};

export default TasksAccordion;
