import React, { useState, useEffect, useRef, useMemo, useId } from "react";
import { formatNumber } from "@/utils/formatters";
import {
  X,
  Save,
  Plus,
  Loader2,
  Calendar,
  User,
  UserPlus,
  Users,
  Eye,
  Weight,
  DollarSign,
  Flag,
  AlertCircle,
  BarChart2,
  Target,
  CheckCircle2,
  Search,
  Link2,
} from "lucide-react";
import clsx from "clsx";
import { BudgetWizardModal } from "@/components/tools/swot/tasks/BudgetWizardModal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export type BudgetDistributionMode = "lump" | "monthly" | "custom";

export interface BudgetDistribution {
  mode: BudgetDistributionMode;
  /** القيم الشهرية — 12 عنصر من يناير (0) إلى ديسمبر (11) */
  monthly: number[];
  /** شهر الدفعة الواحدة (0-11) عند اختيار lump */
  lumpMonth?: number;
  /** شهر بداية التوزيع الشهري (0-11) */
  startMonth?: number;
  /** شهر نهاية التوزيع الشهري (0-11) */
  endMonth?: number;
}

export interface TaskAssigneeSelection {
  memberId?: string | null;
  name: string;
  email?: string | null;
  invite?: boolean;
}

/** نوع ارتباط المهمة: مرتبطة بهدف أو مهمة مستقلة */
export type TaskLinkType = "goal" | "standalone";

/** نصوص الواجهة الخاصة بنوع ارتباط المهمة (مركّزة في مكان واحد — لا يوجد نظام ترجمة في المشروع حالياً) */
export const TASK_LINK_TEXT = {
  sectionLabel: "ارتباط المهمة",
  goalOption: "مرتبطة بهدف",
  standaloneOption: "مهمة مستقلة (منفصلة عن الأهداف)",
  standaloneNote: "ستُنشأ هذه المهمة كنشاط مستقل لا يندرج تحت أي هدف.",
  goalRequiredError:
    "اختر الهدف الذي ترتبط به المهمة، أو غيّر النوع إلى «مهمة مستقلة».",
  weightStandaloneHint: "الوزن النسبي يخص المهام المرتبطة بهدف فقط.",
  standaloneUnavailable: "لا يمكن تحويل هذه المهمة إلى مهمة مستقلة.",
  headerSubtitleWithLink:
    "اختر نوع المهمة (مرتبطة بهدف أو مستقلة) وأدخل تفاصيل التنفيذ لإسنادها إلى فريق العمل",
} as const;

export interface TaskFormData {
  /** نوع الارتباط — الافتراضي "goal" */
  linkType?: TaskLinkType;
  goalId?: string;
  title: string;
  dueDate: string;
  assignee: string;
  assigneeMemberId?: string | null;
  assigneeEmail?: string | null;
  assigneeInvite?: boolean;
  assignees?: TaskAssigneeSelection[];
  follower?: string;
  followerMemberId?: string | null;
  weight?: number | null;
  cost?: number | null;
  currency?: string | null;
  priority: "normal" | "medium" | "high";
  status?: "not_started" | "in_progress" | "overdue" | "completed";
  progress?: number;
  budgetDistribution?: BudgetDistribution;
}

export interface TaskFormGoalOption {
  id: string;
  goalNumber: number;
  title: string;
  planId: string;
  planName: string;
  source?: string;
  currentWeightSum?: number;
  tasksCount?: number;
  canEdit?: boolean;
}

export interface TaskFormMemberOption {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

export interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: TaskFormData | TaskFormData[], addAnother: boolean) => Promise<void>;
  /** وضع النافذة: إضافة / تعديل / إسناد */
  mode?: "add" | "edit" | "assign";
  /** توافق مع الاستدعاءات السابقة */
  isEdit?: boolean;
  /** البيانات الحالية عند التعديل */
  initialData?: TaskFormData | null;
  /** معرّف الهدف المحدد مسبقاً (عند الفتح من هدف معيّن) */
  goalId?: string;
  /** رقم الهدف */
  goalIndex?: number;
  /** نص الهدف (مختصر) */
  goalText?: string;
  /** رقم المهمة (جديدة) */
  taskIndex?: number;
  /** مجموع الأوزان الحالية لمهام الهدف (بدون المهمة الحالية عند التعديل) */
  currentWeightSum?: number;
  /** قائمة الأهداف للاختيار (تُعرض كقائمة بحث فقط عندما لا يكون الهدف محددًا مسبقًا) */
  goals?: TaskFormGoalOption[];
  /** هدف افتراضي للقائمة (مثل فتح النافذة مع ?goalId=...) */
  defaultGoalId?: string;
  /** قائمة أعضاء مساحة العمل */
  members: TaskFormMemberOption[];
  /** عملة المشروع الافتراضية */
  defaultCurrency?: string;
  /** إظهار حقل الحالة حتى في وضع الإضافة (مثل إدارة المهام) */
  showStatusField?: boolean;
  /** السماح بالإسناد لعدة أشخاص (ينشئ مهمة لكل شخص) */
  allowMultiAssign?: boolean;
  /** السماح بدعوة شخص جديد بالبريد الإلكتروني */
  allowInviteByEmail?: boolean;
  /** إظهار زر معالج توزيع الميزانية عند إدخال تكلفة */
  showBudgetWizardButton?: boolean;
  /** استثناء المالك والمشرف من قائمة المسؤولين (false افتراضياً) */
  excludeAdminsFromAssignees?: boolean;
  /** إظهار مفتاح «مرتبطة بهدف / مهمة مستقلة» (يُفعَّل في إدارة المهام فقط) */
  allowStandalone?: boolean;
  /** تعطيل خيار «مهمة مستقلة» (مثل مهام أدوات التحليل التي لا تدعم التحويل) */
  disableStandalone?: boolean;
}

const PRIORITY_OPTIONS: Array<{
  value: TaskFormData["priority"];
  label: string;
  color: string;
}> = [
  { value: "normal", label: "عادية", color: "text-indigo-700 bg-indigo-50/70 border-indigo-400" },
  { value: "medium", label: "متوسطة", color: "text-amber-700 bg-amber-50 border-amber-300" },
  { value: "high", label: "عالية", color: "text-red-700 bg-red-50 border-red-300" },
];

const STATUS_OPTIONS: Array<{ value: NonNullable<TaskFormData["status"]>; label: string }> = [
  { value: "not_started", label: "لم تبدأ" },
  { value: "in_progress", label: "قيد الإنجاز" },
  { value: "overdue", label: "متأخرة" },
  { value: "completed", label: "أُنجزت" },
];

const ADD_STATUS_OPTIONS = STATUS_OPTIONS.filter((s) => s.value !== "overdue");

const ar = (value: number): string => formatNumber(value);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const TaskFormModal: React.FC<TaskFormModalProps> = ({
  open,
  onClose,
  onSave,
  mode,
  isEdit = false,
  initialData,
  goalId: preselectedGoalId,
  goalIndex: propGoalIndex,
  goalText: propGoalText,
  taskIndex: propTaskIndex,
  currentWeightSum: propCurrentWeightSum,
  goals = [],
  defaultGoalId,
  members,
  defaultCurrency = "SAR",
  showStatusField = false,
  allowMultiAssign = false,
  allowInviteByEmail = false,
  showBudgetWizardButton = true,
  excludeAdminsFromAssignees = false,
  allowStandalone = false,
  disableStandalone = false,
}) => {
  const titleId = useId();
  const linkLabelId = useId();
  const standaloneNoteId = useId();
  const weightHintId = useId();
  const isEditMode = Boolean(isEdit || mode === "edit");
  const isAssignMode = mode === "assign";

  // هل الهدف محدد مسبقاً ومغلق؟
  const hasPreselectedGoal = Boolean(preselectedGoalId || (propGoalText && goals.length === 0));

  // نوع ارتباط المهمة (يُطبَّق على المهمة الواحدة وعلى الدفعة كاملة في «إضافة عدة مهام»)
  const [linkType, setLinkType] = useState<TaskLinkType>("goal");
  const initialLinkTypeRef = useRef<TaskLinkType>("goal");
  const showLinkSwitch = allowStandalone && !hasPreselectedGoal;
  const isStandalone = showLinkSwitch && linkType === "standalone";
  const showGoalSelector =
    !hasPreselectedGoal &&
    (goals.length > 0 || showLinkSwitch) &&
    (!showLinkSwitch || linkType === "goal");

  const [form, setForm] = useState<TaskFormData>({
    goalId: preselectedGoalId || defaultGoalId || "",
    title: "",
    dueDate: "",
    assignee: "",
    assigneeMemberId: null,
    assigneeEmail: null,
    follower: "",
    followerMemberId: null,
    weight: null,
    cost: null,
    currency: defaultCurrency,
    priority: "normal",
    status: "not_started",
    progress: 0,
    budgetDistribution: undefined,
  });

  const [errors, setErrors] = useState<
    Partial<Record<keyof TaskFormData | "multiTitles" | "inviteEmail", string>>
  >({});
  const [savingAction, setSavingAction] = useState<"save" | "addAnother" | null>(null);
  const isSaving = savingAction !== null;

  // التبويب: مهمة واحدة / إضافة عدة مهام
  const [addMode, setAddMode] = useState<"single" | "multiple">("single");
  const [multiTitles, setMultiTitles] = useState("");

  // البحث في الأهداف
  const [goalSearch, setGoalSearch] = useState("");
  const [showGoalDropdown, setShowGoalDropdown] = useState(false);

  // البحث في المسؤولين
  const [assigneeSearch, setAssigneeSearch] = useState("");
  const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false);

  // الإسناد لعدة أشخاص
  const [multiAssignMode, setMultiAssignMode] = useState(false);
  const [selectedAssignees, setSelectedAssignees] = useState<TaskAssigneeSelection[]>([]);

  // دعوة شخص جديد بالبريد الإلكتروني
  const [isInviteMode, setIsInviteMode] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");

  // شخص من خارج مساحة العمل (التدفق الكلاسيكي داخل القائمة)
  const [isCustomAssignee, setIsCustomAssignee] = useState(false);
  const [customAssigneeName, setCustomAssigneeName] = useState("");
  const [customAssigneeContact, setCustomAssigneeContact] = useState("");

  // المعني بالمتابعة
  const [followerSearch, setFollowerSearch] = useState("");
  const [showFollowerDropdown, setShowFollowerDropdown] = useState(false);
  const [isCustomFollower, setIsCustomFollower] = useState(false);
  const [customFollowerName, setCustomFollowerName] = useState("");
  const [customFollowerContact, setCustomFollowerContact] = useState("");

  // معالج توزيع الميزانية وتأكيد الإغلاق
  const [showBudgetWizard, setShowBudgetWizard] = useState(false);
  const [showUnsavedConfirm, setShowUnsavedConfirm] = useState(false);

  // تتبع الزيادة المحلية في عدد المهام والوزن عند "حفظ وإضافة مهمة أخرى"
  const [localTaskOffset, setLocalTaskOffset] = useState(0);
  const [localWeightOffset, setLocalWeightOffset] = useState(0);

  // لقطة الحالة الأولية لحساب isDirty
  const initialSnapshotRef = useRef<string>("");

  const dialogRef = useRef<HTMLDivElement>(null);
  const goalRef = useRef<HTMLDivElement>(null);
  const assigneeRef = useRef<HTMLDivElement>(null);
  const followerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const multiTitlesRef = useRef<HTMLTextAreaElement>(null);

  const findMemberMatch = (value?: string | null, memberId?: string | null) => {
    if (memberId) {
      const byId = members.find((m) => m.id === memberId);
      if (byId) return byId;
    }
    if (value) {
      const lower = value.trim().toLowerCase();
      return members.find(
        (m) =>
          m.id === value ||
          m.name.trim().toLowerCase() === lower ||
          (m.email && m.email.trim().toLowerCase() === lower)
      );
    }
    return undefined;
  };

  // تهيئة البيانات عند الفتح أو التبديل
  useEffect(() => {
    if (!open) return;

    setLocalTaskOffset(0);
    setLocalWeightOffset(0);
    setShowUnsavedConfirm(false);

    const initialLink: TaskLinkType =
      allowStandalone && initialData?.linkType === "standalone" ? "standalone" : "goal";
    setLinkType(initialLink);
    initialLinkTypeRef.current = initialLink;

    const resolvedGoalId =
      initialLink === "standalone"
        ? ""
        : initialData?.goalId || preselectedGoalId || defaultGoalId || "";
    const matchedGoal = goals.find((g) => g.id === resolvedGoalId);

    if (initialData) {
      const assigneeMember = findMemberMatch(
        initialData.assignee,
        initialData.assigneeMemberId
      );
      const followerMember = findMemberMatch(
        initialData.follower,
        initialData.followerMemberId
      );
      const nextForm: TaskFormData = {
        ...initialData,
        goalId: resolvedGoalId,
        weight: initialLink === "standalone" ? null : initialData.weight,
        assignee: assigneeMember?.name || initialData.assignee || "",
        assigneeMemberId: assigneeMember?.id || initialData.assigneeMemberId || null,
        assigneeEmail: assigneeMember?.email || initialData.assigneeEmail || null,
        follower: followerMember?.name || initialData.follower || "",
        followerMemberId: followerMember?.id || initialData.followerMemberId || null,
        currency: initialData.currency || defaultCurrency,
        priority: initialData.priority || "normal",
        status: initialData.status || "not_started",
        progress: initialData.progress ?? 0,
      };
      setForm(nextForm);
      setAssigneeSearch(nextForm.assignee);
      setFollowerSearch(nextForm.follower || "");
      setGoalSearch(
        matchedGoal ? `#${ar(matchedGoal.goalNumber)} — ${matchedGoal.title}` : ""
      );
      initialSnapshotRef.current = JSON.stringify({
        goalId: nextForm.goalId,
        title: nextForm.title,
        dueDate: nextForm.dueDate,
        assignee: nextForm.assignee,
        follower: nextForm.follower,
        weight: nextForm.weight,
        cost: nextForm.cost,
        priority: nextForm.priority,
        status: nextForm.status,
        progress: nextForm.progress,
      });
    } else {
      const nextForm: TaskFormData = {
        goalId: resolvedGoalId,
        title: "",
        dueDate: "",
        assignee: "",
        assigneeMemberId: null,
        assigneeEmail: null,
        follower: "",
        followerMemberId: null,
        weight: null,
        cost: null,
        currency: defaultCurrency,
        priority: "normal",
        status: "not_started",
        progress: 0,
        budgetDistribution: undefined,
      };
      setForm(nextForm);
      setAssigneeSearch("");
      setFollowerSearch("");
      setGoalSearch(
        matchedGoal ? `#${ar(matchedGoal.goalNumber)} — ${matchedGoal.title}` : ""
      );
      initialSnapshotRef.current = JSON.stringify({
        goalId: nextForm.goalId,
        title: "",
        dueDate: "",
        assignee: "",
        follower: "",
        weight: null,
        cost: null,
        priority: "normal",
        status: "not_started",
        progress: 0,
      });
    }

    setErrors({});
    setAddMode("single");
    setMultiTitles("");
    setMultiAssignMode(false);
    setSelectedAssignees([]);
    setIsInviteMode(false);
    setInviteName("");
    setInviteEmail("");
    setIsCustomAssignee(false);
    setCustomAssigneeName("");
    setCustomAssigneeContact("");
    setIsCustomFollower(false);
    setCustomFollowerName("");
    setCustomFollowerContact("");
    setShowGoalDropdown(false);
    setShowAssigneeDropdown(false);
    setShowFollowerDropdown(false);
    setShowBudgetWizard(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialData, preselectedGoalId, defaultGoalId, defaultCurrency]);

  // تركيز أولي على حقل العنوان عند الفتح أو تغيير الهدف
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      if (addMode === "multiple") {
        multiTitlesRef.current?.focus();
      } else {
        titleRef.current?.focus();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [open, propGoalIndex, addMode]);

  // حساب هل توجد بيانات غير محفوظة
  const isDirty = useMemo(() => {
    if (multiTitles.trim().length > 0) return true;
    if (selectedAssignees.length > 0) return true;
    if (linkType !== initialLinkTypeRef.current) return true;
    if (isInviteMode && (inviteName.trim() || inviteEmail.trim())) return true;
    const currentSnapshot = JSON.stringify({
      goalId: form.goalId,
      title: form.title,
      dueDate: form.dueDate,
      assignee: form.assignee,
      follower: form.follower,
      weight: form.weight,
      cost: form.cost,
      priority: form.priority,
      status: form.status,
      progress: form.progress,
    });
    return Boolean(initialSnapshotRef.current) && currentSnapshot !== initialSnapshotRef.current;
  }, [form, multiTitles, selectedAssignees, isInviteMode, inviteName, inviteEmail, linkType]);

  const requestClose = () => {
    if (isSaving) return;
    if (isDirty) {
      setShowUnsavedConfirm(true);
    } else {
      onClose();
    }
  };

  // إغلاق القوائم المنسدلة عند النقر خارجها
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (goalRef.current && !goalRef.current.contains(e.target as Node)) {
        setShowGoalDropdown(false);
      }
      if (assigneeRef.current && !assigneeRef.current.contains(e.target as Node)) {
        setShowAssigneeDropdown(false);
      }
      if (followerRef.current && !followerRef.current.contains(e.target as Node)) {
        setShowFollowerDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // حصر التركيز (Focus Trap) وزر Escape
  useEffect(() => {
    if (!open || showUnsavedConfirm || showBudgetWizard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showUnsavedConfirm, showBudgetWizard, isDirty, isSaving]);

  // استخراج بيانات الهدف الحالي (محدد مسبقاً أو مختار من القائمة)
  const selectedGoalObj = useMemo(
    () => goals.find((g) => g.id === form.goalId) || null,
    [goals, form.goalId]
  );

  const effectiveGoalIndex = propGoalIndex ?? selectedGoalObj?.goalNumber;
  const effectiveGoalText = propGoalText ?? selectedGoalObj?.title ?? "";
  const effectiveTaskIndex =
    propTaskIndex !== undefined
      ? propTaskIndex + localTaskOffset
      : selectedGoalObj?.tasksCount !== undefined
        ? selectedGoalObj.tasksCount + 1 + localTaskOffset
        : undefined;

  const baseWeightSum =
    propCurrentWeightSum !== undefined
      ? propCurrentWeightSum
      : selectedGoalObj?.currentWeightSum ?? 0;

  // خصم وزن المهمة الحالية في وضع التعديل إذا تم اختيار نفس الهدف من القائمة
  const adjustedBaseWeight =
    isEditMode &&
    propCurrentWeightSum === undefined &&
    initialData?.goalId === form.goalId &&
    initialData?.weight
      ? Math.max(0, baseWeightSum - initialData.weight)
      : baseWeightSum;

  const effectiveCurrentWeightSum = adjustedBaseWeight + localWeightOffset;
  const showWeightBar = !isStandalone && (hasPreselectedGoal || Boolean(selectedGoalObj));

  const remainingWeight = Math.max(0, 100 - effectiveCurrentWeightSum);
  const numericWeight =
    form.weight !== null && form.weight !== undefined && !Number.isNaN(form.weight)
      ? form.weight
      : 0;
  const weightAfterSave = effectiveCurrentWeightSum + numericWeight;
  const isWeightOver = showWeightBar && weightAfterSave > 100;

  // قوائم البحث المفلترة
  const filteredGoals = useMemo(() => {
    const q = goalSearch.trim().toLowerCase();
    if (!q) return goals;
    // إذا كان النص يطابق الهدف المختار بالفعل فاعرض كل الأهداف لتسهيل التغيير
    if (
      selectedGoalObj &&
      q === `#${ar(selectedGoalObj.goalNumber)} — ${selectedGoalObj.title}`.toLowerCase()
    ) {
      return goals;
    }
    return goals.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.planName.toLowerCase().includes(q) ||
        String(g.goalNumber).includes(q)
    );
  }, [goals, goalSearch, selectedGoalObj]);

  const filteredAssignees = useMemo(() => {
    // إذا كان النص الظاهر هو القيمة المختارة حالياً فاعرض كل الأشخاص ليسهل تغييرها
    const isCurrentSelection =
      !multiAssignMode &&
      Boolean(form.assignee) &&
      assigneeSearch.trim().toLowerCase() === form.assignee.trim().toLowerCase();
    const q = isCurrentSelection ? "" : assigneeSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (excludeAdminsFromAssignees && (m.role === "owner" || m.role === "admin")) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.email && m.email.toLowerCase().includes(q))
      );
    });
  }, [members, assigneeSearch, excludeAdminsFromAssignees, form.assignee, multiAssignMode]);

  const filteredFollowers = useMemo(() => {
    const isCurrentSelection =
      Boolean(form.follower) &&
      followerSearch.trim().toLowerCase() === (form.follower || "").trim().toLowerCase();
    const q = isCurrentSelection ? "" : followerSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.email && m.email.toLowerCase().includes(q))
      );
    });
  }, [members, followerSearch, form.follower]);

  const toggleMultiAssignee = (m: TaskFormMemberOption) => {
    setSelectedAssignees((prev) => {
      const exists = prev.some((x) => (x.memberId && x.memberId === m.id) || x.name === m.name);
      if (exists) {
        return prev.filter((x) => !((x.memberId && x.memberId === m.id) || x.name === m.name));
      }
      return [...prev, { memberId: m.id, name: m.name, email: m.email || null }];
    });
    if (errors.assignee) setErrors((p) => ({ ...p, assignee: undefined }));
  };

  const changeLinkType = (next: TaskLinkType) => {
    if (next === linkType) return;
    if (next === "standalone" && disableStandalone) return;
    setLinkType(next);
    setShowGoalDropdown(false);
    if (next === "standalone") {
      // إفراغ الهدف والوزن عند اختيار «مهمة مستقلة»
      setForm((prev) => ({ ...prev, goalId: "", weight: null }));
      setGoalSearch("");
    }
    setLocalTaskOffset(0);
    setLocalWeightOffset(0);
    setErrors((p) => ({ ...p, goalId: undefined, weight: undefined }));
  };

  const handleLinkKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const next: TaskLinkType =
      e.key === "Home" ? "goal" : e.key === "End" ? "standalone" : linkType === "goal" ? "standalone" : "goal";
    if (next === "standalone" && disableStandalone) return;
    changeLinkType(next);
    requestAnimationFrame(() => {
      dialogRef.current
        ?.querySelector<HTMLElement>(`[data-link-type="${next}"]`)
        ?.focus();
    });
  };

  const validate = (): boolean => {
    const newErrors: Partial<Record<keyof TaskFormData | "multiTitles" | "inviteEmail", string>> = {};

    if (showGoalSelector && !form.goalId) {
      newErrors.goalId = showLinkSwitch
        ? TASK_LINK_TEXT.goalRequiredError
        : "يجب اختيار الهدف التابع له المهمة.";
    }

    if (addMode === "single") {
      if (!form.title.trim()) newErrors.title = "عنوان المهمة مطلوب.";
      if (form.weight !== null && form.weight !== undefined) {
        if (Number.isNaN(form.weight) || form.weight < 0 || form.weight > 100) {
          newErrors.weight = "الوزن يجب أن يكون بين 0% و 100%.";
        } else if (isWeightOver) {
          newErrors.weight = `مجموع الأوزان سيتجاوز 100%. المتبقي: ${ar(remainingWeight)}%.`;
        }
      }
      if (form.cost !== null && form.cost !== undefined && (Number.isNaN(form.cost) || form.cost < 0)) {
        newErrors.cost = "التكلفة لا يمكن أن تكون سالبة.";
      }
    } else {
      const titles = multiTitles
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean);
      if (titles.length === 0) newErrors.multiTitles = "يجب إدخال مهمة واحدة على الأقل.";
    }

    if (!form.dueDate) newErrors.dueDate = "تاريخ الإنجاز مطلوب.";

    // التحقق من المسؤول عن التنفيذ
    if (isInviteMode) {
      const cleanEmail = inviteEmail.trim();
      const cleanName = inviteName.trim();
      if (!cleanEmail && !cleanName) {
        newErrors.assignee = "أدخل اسم أو بريد المسؤول الجديد.";
      } else if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
        newErrors.inviteEmail = "أدخل بريداً إلكترونياً صالحاً لإرسال الدعوة.";
      }
    } else if (multiAssignMode) {
      if (selectedAssignees.length === 0) {
        newErrors.assignee = "يجب تحديد مسؤول واحد على الأقل.";
      }
    } else if (!form.assignee.trim()) {
      newErrors.assignee = "يجب تحديد المسؤول عن التنفيذ.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async (addAnother: boolean) => {
    if (isSaving) return;
    if (!validate()) return;

    // تجهيز قائمة المسؤولين
    let resolvedAssignees: TaskAssigneeSelection[] = [];
    if (isInviteMode) {
      const cleanEmail = inviteEmail.trim();
      const cleanName = inviteName.trim() || cleanEmail;
      resolvedAssignees = [
        { memberId: null, name: cleanName, email: cleanEmail, invite: true },
      ];
    } else if (multiAssignMode) {
      resolvedAssignees = selectedAssignees;
    } else {
      resolvedAssignees = [
        {
          memberId: form.assigneeMemberId || null,
          name: form.assignee.trim(),
          email: form.assigneeEmail || null,
        },
      ];
    }

    const primaryAssignee = resolvedAssignees[0];
    const resolvedStatus: NonNullable<TaskFormData["status"]> =
      isEditMode || showStatusField ? form.status || "not_started" : "not_started";
    const resolvedProgress =
      resolvedStatus === "completed" ? 100 : isEditMode ? form.progress ?? 0 : 0;

    setSavingAction(addAnother ? "addAnother" : "save");
    try {
      let addedCount = 1;
      let addedWeight = 0;

      if (addMode === "single") {
        const payload: TaskFormData = {
          ...form,
          linkType: isStandalone ? "standalone" : "goal",
          goalId: isStandalone ? undefined : form.goalId || preselectedGoalId || undefined,
          title: form.title.trim(),
          assignee: primaryAssignee.name,
          assigneeMemberId: primaryAssignee.memberId ?? null,
          assigneeEmail: primaryAssignee.email ?? null,
          assigneeInvite: primaryAssignee.invite,
          assignees: resolvedAssignees,
          follower: form.follower?.trim() || "",
          followerMemberId: form.followerMemberId || null,
          weight: isStandalone ? null : form.weight ?? null,
          cost: form.cost ?? null,
          currency:
            form.cost !== null && form.cost !== undefined
              ? form.currency || defaultCurrency
              : null,
          status: resolvedStatus,
          progress: resolvedProgress,
        };
        addedCount = Math.max(1, resolvedAssignees.length);
        addedWeight = isStandalone ? 0 : (form.weight ?? 0) * addedCount;
        await onSave(payload, addAnother);
      } else {
        const titles = multiTitles
          .split("\n")
          .map((t) => t.trim())
          .filter(Boolean);
        const totalInstances = titles.length * Math.max(1, resolvedAssignees.length);
        const wPerTask =
          showWeightBar && remainingWeight >= totalInstances
            ? Math.floor(remainingWeight / totalInstances)
            : null;

        const tasksToSave: TaskFormData[] = titles.map((title) => ({
          ...form,
          linkType: isStandalone ? ("standalone" as const) : ("goal" as const),
          goalId: isStandalone ? undefined : form.goalId || preselectedGoalId || undefined,
          title,
          assignee: primaryAssignee.name,
          assigneeMemberId: primaryAssignee.memberId ?? null,
          assigneeEmail: primaryAssignee.email ?? null,
          assigneeInvite: primaryAssignee.invite,
          assignees: resolvedAssignees,
          follower: form.follower?.trim() || "",
          followerMemberId: form.followerMemberId || null,
          weight: wPerTask,
          cost: null,
          currency: null,
          status: resolvedStatus,
          progress: resolvedProgress,
          budgetDistribution: undefined,
        }));
        addedCount = totalInstances;
        addedWeight = wPerTask ? wPerTask * totalInstances : 0;
        await onSave(tasksToSave, addAnother);
      }

      if (addAnother) {
        // الإبقاء على الهدف والمسؤول وتاريخ الإنجاز لتسريع الإدخال المتتابع
        const preservedGoalId = isStandalone ? "" : form.goalId || preselectedGoalId || "";
        const preservedAssignee = isInviteMode ? "" : form.assignee;
        const preservedAssigneeId = isInviteMode ? null : form.assigneeMemberId;
        const preservedAssigneeEmail = isInviteMode ? null : form.assigneeEmail;

        const nextForm: TaskFormData = {
          goalId: preservedGoalId,
          title: "",
          dueDate: form.dueDate,
          assignee: preservedAssignee,
          assigneeMemberId: preservedAssigneeId,
          assigneeEmail: preservedAssigneeEmail,
          follower: form.follower || "",
          followerMemberId: form.followerMemberId || null,
          weight: null,
          cost: null,
          currency: form.currency || defaultCurrency,
          priority: "normal",
          status: "not_started",
          progress: 0,
          budgetDistribution: undefined,
        };
        setForm(nextForm);
        setMultiTitles("");
        if (isInviteMode) {
          setIsInviteMode(false);
          setInviteName("");
          setInviteEmail("");
          setAssigneeSearch("");
        }
        setErrors({});
        setIsCustomAssignee(false);
        setIsCustomFollower(false);
        setLocalTaskOffset((prev) => prev + addedCount);
        setLocalWeightOffset((prev) => prev + addedWeight);

        initialLinkTypeRef.current = linkType;
        initialSnapshotRef.current = JSON.stringify({
          goalId: nextForm.goalId,
          title: "",
          dueDate: nextForm.dueDate,
          assignee: nextForm.assignee,
          follower: nextForm.follower,
          weight: null,
          cost: null,
          priority: "normal",
          status: "not_started",
          progress: 0,
        });

        setTimeout(() => {
          if (addMode === "single") titleRef.current?.focus();
          else multiTitlesRef.current?.focus();
        }, 50);
      }
    } catch {
      // onSave يعرض رسالة الخطأ المناسبة
    } finally {
      setSavingAction(null);
    }
  };

  if (!open) return null;

  // عنوان ووصف الترويسة السياقي
  const headerTitle = isEditMode
    ? effectiveGoalIndex && effectiveTaskIndex
      ? `تعديل مهمة ${ar(effectiveGoalIndex)}.${ar(effectiveTaskIndex)}`
      : "تعديل المهمة"
    : !(showGoalSelector || showLinkSwitch)
      ? effectiveGoalIndex && effectiveTaskIndex
        ? `إضافة مهمة ${ar(effectiveGoalIndex)}.${ar(effectiveTaskIndex)} للهدف رقم ${ar(effectiveGoalIndex)}`
        : "إضافة مهمة للهدف"
      : isAssignMode
        ? "إضافة وإسناد مهمة"
        : "إضافة مهمة جديدة";

  const headerSubtitle = effectiveGoalText
    ? effectiveGoalText
    : showLinkSwitch
      ? TASK_LINK_TEXT.headerSubtitleWithLink
      : "اختر الهدف التابع له المهمة وأدخل تفاصيل التنفيذ لإسنادها إلى فريق العمل";

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center sm:p-4"
      dir="rtl"
    >
      {/* خلفية معتمة */}
      <div
        className="absolute inset-0 bg-slate-900/35 backdrop-blur-[2px]"
        onClick={requestClose}
        aria-hidden="true"
      />

      {/* نافذة النموذج الموحدة */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[88dvh] rounded-t-2xl sm:rounded-2xl bg-white shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] border border-slate-200/90 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-gradient-to-l from-slate-50 to-white shrink-0">
          <div className="flex flex-col gap-1 min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-slate-900 truncate">
              {headerTitle}
            </h2>
            <p className="text-xs text-slate-500 line-clamp-1 max-w-md" title={headerSubtitle}>
              {headerSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="إغلاق"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* شريط التبويبات: مهمة واحدة / إضافة عدة مهام */}
        {!isEditMode && (
          <div className="px-5 pt-5 pb-2 shrink-0">
            <div className="flex p-1 bg-slate-100/80 rounded-xl" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={addMode === "single"}
                onClick={() => {
                  setAddMode("single");
                  setErrors({});
                }}
                className={clsx(
                  "flex-1 py-2 text-sm font-bold rounded-lg transition-all",
                  addMode === "single"
                    ? "bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200/50"
                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
                )}
              >
                مهمة واحدة
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={addMode === "multiple"}
                onClick={() => {
                  setAddMode("multiple");
                  setErrors({});
                }}
                className={clsx(
                  "flex-1 py-2 text-sm font-bold rounded-lg transition-all",
                  addMode === "multiple"
                    ? "bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200/50"
                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
                )}
              >
                إضافة عدة مهام
              </button>
            </div>
          </div>
        )}

        {/* شريط مجموع الأوزان — يظهر عند وجود هدف محدد */}
        {showWeightBar && (
          <div
            className={clsx(
              "px-5 py-2.5 bg-slate-50 border-b border-slate-100 shrink-0",
              !isEditMode && "border-t mt-3"
            )}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-600">مجموع الأوزان</span>
              <span
                className={clsx(
                  "font-bold",
                  isWeightOver
                    ? "text-red-600"
                    : weightAfterSave === 100
                      ? "text-emerald-600"
                      : "text-amber-600"
                )}
              >
                {ar(weightAfterSave)}%{" "}
                {isWeightOver
                  ? `— تجاوز بـ ${ar(weightAfterSave - 100)}%`
                  : weightAfterSave === 100
                    ? "✓ مكتمل"
                    : `— متبقٍّ ${ar(100 - weightAfterSave)}%`}
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
              <div
                className={clsx(
                  "h-full rounded-full transition-all duration-500",
                  isWeightOver
                    ? "bg-red-500"
                    : weightAfterSave === 100
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                )}
                style={{ width: `${Math.min(weightAfterSave, 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* جسم النموذج */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* مفتاح نوع الارتباط: مرتبطة بهدف / مهمة مستقلة */}
          {showLinkSwitch && (
            <div>
              <span id={linkLabelId} className="block text-sm font-bold text-slate-700 mb-1.5">
                <Link2 className="w-3.5 h-3.5 inline-block ml-1 opacity-50" aria-hidden="true" />
                {TASK_LINK_TEXT.sectionLabel}
              </span>
              <div
                role="radiogroup"
                aria-labelledby={linkLabelId}
                aria-describedby={isStandalone ? standaloneNoteId : undefined}
                onKeyDown={handleLinkKeyDown}
                className="flex p-1 bg-slate-100/80 rounded-xl"
              >
                {(
                  [
                    { value: "goal", label: TASK_LINK_TEXT.goalOption },
                    { value: "standalone", label: TASK_LINK_TEXT.standaloneOption },
                  ] as Array<{ value: TaskLinkType; label: string }>
                ).map((opt) => {
                  const active = linkType === opt.value;
                  const optDisabled = opt.value === "standalone" && disableStandalone;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      data-link-type={opt.value}
                      aria-checked={active}
                      aria-disabled={optDisabled || undefined}
                      tabIndex={active ? 0 : -1}
                      title={optDisabled ? TASK_LINK_TEXT.standaloneUnavailable : undefined}
                      onClick={() => !optDisabled && changeLinkType(opt.value)}
                      className={clsx(
                        "flex-1 py-2 px-2 text-sm font-bold rounded-lg transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50",
                        active
                          ? "bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200/50"
                          : optDisabled
                            ? "text-slate-400 cursor-not-allowed"
                            : "text-slate-500 hover:text-slate-700 hover:bg-slate-200/50"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {isStandalone && (
                <p
                  id={standaloneNoteId}
                  className="text-xs text-slate-500 mt-2 flex items-start gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-px text-indigo-500" aria-hidden="true" />
                  {TASK_LINK_TEXT.standaloneNote}
                </p>
              )}
            </div>
          )}

          {/* حقل الهدف التابع له المهمة — يظهر فقط عند عدم تحديد الهدف مسبقاً (وعند اختيار «مرتبطة بهدف») */}
          {showGoalSelector && (
            <div ref={goalRef} className="relative">
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                <Target className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                الهدف التابع له المهمة <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={goalSearch}
                  onChange={(e) => {
                    setGoalSearch(e.target.value);
                    setShowGoalDropdown(true);
                    if (form.goalId) {
                      setForm((prev) => ({ ...prev, goalId: "" }));
                    }
                    if (errors.goalId) setErrors((p) => ({ ...p, goalId: undefined }));
                  }}
                  onFocus={(e) => {
                    setShowGoalDropdown(true);
                    e.currentTarget.select();
                  }}
                  placeholder="ابحث عن الهدف أو الخطة..."
                  aria-required="true"
                  aria-invalid={errors.goalId ? true : undefined}
                  className={clsx(
                    "w-full pr-4 pl-10 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                    errors.goalId
                      ? "border-red-300 focus:ring-red-400/30"
                      : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                  )}
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {showGoalDropdown && (
                <div className="absolute z-30 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto flex flex-col">
                  {filteredGoals.length > 0 ? (
                    filteredGoals.map((g) => {
                      const isSelected = g.id === form.goalId;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({ ...prev, goalId: g.id }));
                            setGoalSearch(`#${ar(g.goalNumber)} — ${g.title}`);
                            setShowGoalDropdown(false);
                            setLocalTaskOffset(0);
                            setLocalWeightOffset(0);
                            if (errors.goalId) setErrors((p) => ({ ...p, goalId: undefined }));
                          }}
                          className={clsx(
                            "w-full flex items-start justify-between gap-2 px-4 py-2.5 text-right transition-colors border-b border-slate-50 last:border-b-0",
                            isSelected ? "bg-indigo-50/90" : "hover:bg-indigo-50/60"
                          )}
                        >
                          <div className="flex flex-col items-start min-w-0 flex-1">
                            <span className="text-sm font-semibold text-slate-800 line-clamp-1">
                              #{ar(g.goalNumber)} — {g.title}
                            </span>
                            <span className="text-[11px] text-slate-400 truncate max-w-full">
                              {g.planName}
                            </span>
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-4 py-3 text-xs text-slate-500 text-center">
                      لا توجد أهداف مطابقة للبحث
                    </div>
                  )}
                </div>
              )}

              {errors.goalId && (
                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.goalId}
                </p>
              )}
            </div>
          )}

          {/* عنوان المهمة — عرض كامل */}
          {addMode === "single" && (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                عنوان المهمة <span className="text-red-500">*</span>
              </label>
              <input
                ref={titleRef}
                type="text"
                value={form.title}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  if (errors.title) setErrors((p) => ({ ...p, title: undefined }));
                }}
                placeholder="مثال: تصميم الهوية البصرية للمشروع"
                className={clsx(
                  "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                  errors.title
                    ? "border-red-300 focus:ring-red-400/30"
                    : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                )}
              />
              {errors.title && (
                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.title}
                </p>
              )}
            </div>
          )}

          {/* عناوين المهام — متعدد */}
          {addMode === "multiple" && (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-2">
                عناوين المهام <span className="text-red-500">*</span>
                <span className="text-[11px] font-normal text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                  كل مهمة في سطر منفصل
                </span>
              </label>
              <textarea
                ref={multiTitlesRef}
                rows={5}
                value={multiTitles}
                onChange={(e) => {
                  setMultiTitles(e.target.value);
                  if (errors.multiTitles) setErrors((p) => ({ ...p, multiTitles: undefined }));
                }}
                placeholder={"المهمة الأولى...\nالمهمة الثانية...\nالمهمة الثالثة..."}
                className={clsx(
                  "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all resize-none leading-relaxed",
                  errors.multiTitles
                    ? "border-red-300 focus:ring-red-400/30"
                    : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                )}
              />
              {errors.multiTitles && (
                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.multiTitles}
                </p>
              )}
            </div>
          )}

          {/* شبكة من عمودين */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* تاريخ الإنجاز */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                <Calendar className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                تاريخ الإنجاز <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => {
                  setForm({ ...form, dueDate: e.target.value });
                  if (errors.dueDate) setErrors((p) => ({ ...p, dueDate: undefined }));
                }}
                className={clsx(
                  "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                  errors.dueDate
                    ? "border-red-300 focus:ring-red-400/30"
                    : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                )}
              />
              {errors.dueDate && (
                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.dueDate}
                </p>
              )}
            </div>

            {/* الأهمية */}
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                <Flag className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                الأهمية
              </label>
              <div className="flex gap-2">
                {PRIORITY_OPTIONS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setForm({ ...form, priority: p.value })}
                    className={clsx(
                      "flex-1 py-2.5 rounded-xl border text-xs font-bold transition-all",
                      form.priority === p.value
                        ? `${p.color} ring-2 ring-offset-1 ring-current shadow-sm`
                        : "text-slate-400 bg-white border-slate-200 hover:bg-slate-50"
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* المسؤول عن التنفيذ */}
            <div ref={assigneeRef}>
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                <User className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                المسؤول عن التنفيذ <span className="text-red-500">*</span>
              </label>

              {isInviteMode ? (
                <div className="flex flex-col gap-2 bg-indigo-50/40 p-3 rounded-xl border border-indigo-200">
                  <input
                    type="text"
                    placeholder="اسم المسؤول الجديد"
                    value={inviteName}
                    onChange={(e) => {
                      setInviteName(e.target.value);
                      if (errors.assignee) setErrors((p) => ({ ...p, assignee: undefined }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                  />
                  <input
                    type="email"
                    placeholder="name@company.com"
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (errors.inviteEmail || errors.assignee) {
                        setErrors((p) => ({ ...p, inviteEmail: undefined, assignee: undefined }));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                  />
                  <p className="text-[11px] text-indigo-700">
                    سيتم إرسال دعوة وإشعار بالمهمة تلقائياً إلى هذا البريد.
                  </p>
                </div>
              ) : isCustomAssignee ? (
                <div className="flex flex-col gap-2 mt-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <input
                    type="text"
                    placeholder="الاسم الكامل"
                    value={customAssigneeName}
                    onChange={(e) => setCustomAssigneeName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                  <input
                    type="text"
                    placeholder="رقم الجوال أو الإيميل"
                    value={customAssigneeContact}
                    onChange={(e) => setCustomAssigneeContact(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                  <div className="flex gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (customAssigneeName.trim()) {
                          const contact = customAssigneeContact.trim();
                          const val = contact
                            ? `${customAssigneeName.trim()} (${contact})`
                            : customAssigneeName.trim();
                          const contactIsEmail = EMAIL_REGEX.test(contact);
                          setForm({
                            ...form,
                            assignee: val,
                            assigneeMemberId: null,
                            assigneeEmail: contactIsEmail ? contact : null,
                          });
                          setAssigneeSearch(val);
                          setIsCustomAssignee(false);
                          setShowAssigneeDropdown(false);
                          if (errors.assignee) setErrors((p) => ({ ...p, assignee: undefined }));
                        }
                      }}
                      className="flex-1 py-2 bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold hover:bg-indigo-200 transition-colors"
                    >
                      إضافة
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCustomAssignee(false)}
                      className="flex-1 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : multiAssignMode ? (
                <div className="relative">
                  {selectedAssignees.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {selectedAssignees.map((item) => (
                        <span
                          key={item.memberId || item.name}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-bold"
                        >
                          <span>{item.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAssignees((prev) =>
                                prev.filter(
                                  (x) =>
                                    !((x.memberId && x.memberId === item.memberId) || x.name === item.name)
                                )
                              )
                            }
                            aria-label={`إزالة ${item.name}`}
                            className="hover:text-indigo-900"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    value={assigneeSearch}
                    onChange={(e) => {
                      setAssigneeSearch(e.target.value);
                      setShowAssigneeDropdown(true);
                    }}
                    onFocus={() => setShowAssigneeDropdown(true)}
                    placeholder="ابحث واختر عدة أعضاء..."
                    className={clsx(
                      "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                      errors.assignee
                        ? "border-red-300 focus:ring-red-400/30"
                        : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                    )}
                  />
                  {showAssigneeDropdown && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto flex flex-col">
                      {filteredAssignees.length > 0 ? (
                        filteredAssignees.map((m) => {
                          const checked = selectedAssignees.some(
                            (x) => (x.memberId && x.memberId === m.id) || x.name === m.name
                          );
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleMultiAssignee(m)}
                              className={clsx(
                                "w-full flex items-center justify-between gap-2 px-4 py-2.5 text-right transition-colors",
                                checked ? "bg-indigo-50" : "hover:bg-indigo-50/60"
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold shrink-0">
                                  {m.name.charAt(0)}
                                </span>
                                <div className="flex flex-col items-start min-w-0">
                                  <span className="text-sm font-semibold text-slate-800 truncate">
                                    {m.name}
                                  </span>
                                  {m.email && (
                                    <span className="text-[11px] text-slate-400 truncate" data-clarity-mask="true">
                                      {m.email}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {checked && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-4 py-3 text-xs text-slate-500 text-center">
                          لا توجد نتائج مطابقة
                        </div>
                      )}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-400 mt-1">
                    ستُنشأ مهمة مستقلة لكل شخص يتم اختياره.
                  </p>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="text"
                    value={assigneeSearch}
                    onChange={(e) => {
                      setAssigneeSearch(e.target.value);
                      setShowAssigneeDropdown(true);
                      setForm({
                        ...form,
                        assignee: "",
                        assigneeMemberId: null,
                        assigneeEmail: null,
                      });
                    }}
                    onFocus={(e) => {
                      setShowAssigneeDropdown(true);
                      e.currentTarget.select();
                    }}
                    placeholder="ابحث في فريق العمل..."
                    className={clsx(
                      "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                      errors.assignee
                        ? "border-red-300 focus:ring-red-400/30"
                        : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                    )}
                  />
                  {showAssigneeDropdown && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto flex flex-col">
                      {filteredAssignees.length > 0 ? (
                        filteredAssignees.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setForm({
                                ...form,
                                assignee: m.name,
                                assigneeMemberId: m.id,
                                assigneeEmail: m.email || null,
                              });
                              setAssigneeSearch(m.name);
                              setShowAssigneeDropdown(false);
                              if (errors.assignee) setErrors((p) => ({ ...p, assignee: undefined }));
                            }}
                            className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-indigo-50 text-right transition-colors"
                          >
                            <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold shrink-0">
                              {m.name.charAt(0)}
                            </span>
                            <div className="flex flex-col items-start min-w-0">
                              <span className="text-sm font-semibold text-slate-800 truncate">
                                {m.name}
                              </span>
                              {m.email && (
                                <span className="text-[11px] text-slate-400 truncate" data-clarity-mask="true">
                                  {m.email}
                                </span>
                              )}
                            </div>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-3 text-xs text-slate-500 text-center">
                          لا توجد نتائج مطابقة
                        </div>
                      )}

                      <div className="p-2 border-t border-slate-100 bg-slate-50 mt-auto sticky bottom-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomAssignee(true);
                            setCustomAssigneeName(assigneeSearch);
                            setCustomAssigneeContact("");
                          }}
                          className="w-full flex items-center justify-center gap-2 py-2 text-xs font-bold text-indigo-600 bg-white border border-indigo-200 rounded-lg hover:bg-indigo-50 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة شخص من خارج مساحة العمل
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!isEditMode && (allowMultiAssign || allowInviteByEmail) && (
                <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] font-bold">
                  {allowMultiAssign && members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsInviteMode(false);
                        setIsCustomAssignee(false);
                        setMultiAssignMode((prev) => {
                          const next = !prev;
                          if (next && form.assignee && selectedAssignees.length === 0) {
                            setSelectedAssignees([
                              {
                                memberId: form.assigneeMemberId || null,
                                name: form.assignee,
                                email: form.assigneeEmail || null,
                              },
                            ]);
                          }
                          return next;
                        });
                        setErrors((p) => ({ ...p, assignee: undefined, inviteEmail: undefined }));
                      }}
                      className={clsx(
                        "inline-flex items-center gap-1 transition-colors",
                        multiAssignMode
                          ? "text-indigo-700 underline"
                          : "text-indigo-600 hover:text-indigo-800"
                      )}
                    >
                      <Users className="w-3 h-3" />
                      <span>{multiAssignMode ? "مسؤول واحد" : "إسناد لعدة أشخاص"}</span>
                    </button>
                  )}

                  {allowInviteByEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        setMultiAssignMode(false);
                        setIsCustomAssignee(false);
                        setIsInviteMode((prev) => !prev);
                        setErrors((p) => ({ ...p, assignee: undefined, inviteEmail: undefined }));
                      }}
                      className={clsx(
                        "inline-flex items-center gap-1 transition-colors",
                        isInviteMode
                          ? "text-indigo-700 underline"
                          : "text-indigo-600 hover:text-indigo-800"
                      )}
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>{isInviteMode ? "اختيار من الفريق" : "دعوة بالبريد"}</span>
                    </button>
                  )}
                </div>
              )}

              {(errors.assignee || errors.inviteEmail) && (
                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.assignee || errors.inviteEmail}
                </p>
              )}
            </div>

            {/* المعني بالمتابعة */}
            <div ref={followerRef} className="relative">
              <label className="block text-sm font-bold text-slate-700 mb-1.5">
                <Eye className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                المعني بالمتابعة{" "}
                <span className="text-xs font-normal text-slate-400 mr-1">(اختياري)</span>
              </label>

              {isCustomFollower ? (
                <div className="flex flex-col gap-2 mt-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <input
                    type="text"
                    placeholder="الاسم الكامل"
                    value={customFollowerName}
                    onChange={(e) => setCustomFollowerName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                  <input
                    type="text"
                    placeholder="رقم الجوال أو الإيميل"
                    value={customFollowerContact}
                    onChange={(e) => setCustomFollowerContact(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                  <div className="flex gap-2 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (customFollowerName.trim()) {
                          const val = customFollowerContact.trim()
                            ? `${customFollowerName.trim()} (${customFollowerContact.trim()})`
                            : customFollowerName.trim();
                          setForm({ ...form, follower: val, followerMemberId: null });
                          setFollowerSearch(val);
                          setIsCustomFollower(false);
                          setShowFollowerDropdown(false);
                        }
                      }}
                      className="flex-1 py-2 bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold hover:bg-indigo-200 transition-colors"
                    >
                      إضافة
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCustomFollower(false)}
                      className="flex-1 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={followerSearch}
                    onChange={(e) => {
                      setFollowerSearch(e.target.value);
                      setShowFollowerDropdown(true);
                      setForm({ ...form, follower: "", followerMemberId: null });
                    }}
                    onFocus={(e) => {
                      setShowFollowerDropdown(true);
                      e.currentTarget.select();
                    }}
                    placeholder="ابحث في فريق العمل..."
                    className={clsx(
                      "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                      errors.follower
                        ? "border-red-300 focus:ring-red-400/30"
                        : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                    )}
                  />
                  {showFollowerDropdown && (
                    <div className="absolute z-20 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto flex flex-col">
                      {filteredFollowers.length > 0 ? (
                        filteredFollowers.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setForm({
                                ...form,
                                follower: m.name,
                                followerMemberId: m.id,
                              });
                              setFollowerSearch(m.name);
                              setShowFollowerDropdown(false);
                            }}
                            className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-indigo-50 text-right transition-colors"
                          >
                            <span className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold shrink-0">
                              {m.name.charAt(0)}
                            </span>
                            <div className="flex flex-col items-start min-w-0">
                              <span className="text-sm font-semibold text-slate-800 truncate">
                                {m.name}
                              </span>
                              {m.email && (
                                <span className="text-[11px] text-slate-400 truncate" data-clarity-mask="true">
                                  {m.email}
                                </span>
                              )}
                            </div>
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-3 text-xs text-slate-500 text-center">
                          لا توجد نتائج مطابقة
                        </div>
                      )}

                      <div className="p-2 border-t border-slate-100 bg-slate-50 mt-auto sticky bottom-0">
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomFollower(true);
                            setCustomFollowerName(followerSearch);
                            setCustomFollowerContact("");
                          }}
                          className="w-full flex items-center justify-center gap-2 py-2 text-xs font-bold text-indigo-600 bg-white border border-indigo-200 rounded-lg hover:bg-indigo-50 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          إضافة شخص من خارج مساحة العمل
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              {errors.follower && (
                <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  {errors.follower}
                </p>
              )}
            </div>

            {/* الوزن النسبي + التكلفة — صف واحد في وضع المهمة الواحدة */}
            {addMode === "single" && (
              <>
                {/* الوزن النسبي */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    <Weight className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                    الوزن النسبي (%){" "}
                    <span className="text-xs font-normal text-slate-400 mr-1">(اختياري)</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={showWeightBar ? remainingWeight : 100}
                    disabled={isStandalone}
                    aria-describedby={isStandalone ? weightHintId : undefined}
                    value={form.weight === null || form.weight === undefined ? "" : form.weight}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setForm({ ...form, weight: raw === "" ? null : parseInt(raw, 10) });
                      if (errors.weight) setErrors((p) => ({ ...p, weight: undefined }));
                    }}
                    placeholder="—"
                    className={clsx(
                      "w-full px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                      isStandalone && "bg-slate-50 text-slate-400 cursor-not-allowed",
                      errors.weight
                        ? "border-red-300 focus:ring-red-400/30"
                        : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                    )}
                  />
                  {isStandalone && (
                    <p id={weightHintId} className="text-[11px] text-slate-500 mt-1">
                      {TASK_LINK_TEXT.weightStandaloneHint}
                    </p>
                  )}
                  {errors.weight && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {errors.weight}
                    </p>
                  )}
                </div>

                {/* تكلفة المهمة */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    <DollarSign className="w-3.5 h-3.5 inline-block ml-1 opacity-50" />
                    تكلفة المهمة{" "}
                    <span className="text-xs font-normal text-slate-400 mr-1">(اختياري)</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={form.cost === null || form.cost === undefined ? "" : form.cost}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const newCost = raw === "" ? null : parseFloat(raw);
                        setForm({
                          ...form,
                          cost: newCost,
                          budgetDistribution:
                            newCost !== null && !Number.isNaN(newCost) && newCost > 0
                              ? form.budgetDistribution
                              : undefined,
                        });
                        if (errors.cost) setErrors((p) => ({ ...p, cost: undefined }));
                      }}
                      placeholder="—"
                      className={clsx(
                        "flex-1 px-4 py-3 rounded-xl border bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all",
                        errors.cost
                          ? "border-red-300 focus:ring-red-400/30"
                          : "border-slate-200 focus:ring-indigo-500/30 focus:border-indigo-400"
                      )}
                    />
                    <select
                      aria-label="العملة"
                      value={form.currency || defaultCurrency}
                      onChange={(e) => setForm({ ...form, currency: e.target.value })}
                      className="w-20 px-2 py-3 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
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
                  {errors.cost && (
                    <p className="text-xs text-red-500 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {errors.cost}
                    </p>
                  )}

                  {showBudgetWizardButton &&
                    form.cost !== null &&
                    form.cost !== undefined &&
                    form.cost > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowBudgetWizard(true)}
                        className={clsx(
                          "mt-2 w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-bold transition-all",
                          form.budgetDistribution
                            ? "bg-violet-600 text-white border-violet-600 shadow-sm"
                            : "bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100"
                        )}
                      >
                        <BarChart2 className="w-3.5 h-3.5" />
                        {form.budgetDistribution
                          ? "تم تحديد التوزيع — اضغط للتعديل"
                          : "توزيع الميزانية"}
                      </button>
                    )}
                </div>
              </>
            )}

            {addMode === "multiple" && (
              <div className="col-span-1 sm:col-span-2 mt-1">
                <div className="flex items-start gap-2.5 px-4 py-3.5 bg-indigo-50/70 border border-indigo-100 rounded-xl text-indigo-700 text-[13px] font-semibold leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" />
                  <div>
                    {showWeightBar
                      ? `سيتم تقسيم الوزن المتبقي (${ar(remainingWeight)}%) بالتساوي على المهام المضافة.`
                      : "سيتم إنشاء كل سطر كمهمة مستقلة بنفس الإعدادات المختارة."}
                    <span className="block mt-1 font-normal opacity-80 text-xs">
                      (التكلفة تبقى فارغة ويمكن تعديلها لاحقاً لكل مهمة على حدة).
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* الحالة (في وضع التعديل أو عند التفعيل السياقي في إدارة المهام) */}
          {(isEditMode || showStatusField) && (
            <div
              className={clsx(
                "grid grid-cols-1 gap-4 pt-3 border-t border-slate-100",
                isEditMode && "sm:grid-cols-2"
              )}
            >
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">الحالة</label>
                <select
                  value={form.status || "not_started"}
                  onChange={(e) => {
                    const newStatus = e.target.value as TaskFormData["status"];
                    setForm({
                      ...form,
                      status: newStatus,
                      progress:
                        newStatus === "completed"
                          ? 100
                          : newStatus === "not_started"
                            ? 0
                            : form.progress,
                    });
                  }}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400"
                >
                  {(isEditMode ? STATUS_OPTIONS : ADD_STATUS_OPTIONS).map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {isEditMode && (
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5">
                    نسبة الإنجاز: {ar(form.progress || 0)}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={form.progress || 0}
                    onChange={(e) => {
                      const p = parseInt(e.target.value, 10);
                      setForm({
                        ...form,
                        progress: p,
                        status:
                          p === 100
                            ? "completed"
                            : form.status === "completed"
                              ? "in_progress"
                              : form.status,
                      });
                    }}
                    className="w-full h-2 bg-slate-200 rounded-full appearance-none cursor-pointer accent-indigo-600"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                    <span>0%</span>
                    <span>50%</span>
                    <span>100%</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 py-4 bg-slate-50 border-t border-slate-100 shrink-0">
          <button
            type="button"
            onClick={requestClose}
            disabled={isSaving}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:opacity-50"
          >
            إلغاء
          </button>

          {!isEditMode && (
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={isSaving}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-5 py-2.5 text-sm font-bold text-indigo-700 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2 disabled:opacity-50"
            >
              {savingAction === "addAnother" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>حفظ وإضافة مهمة أخرى</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={isSaving}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1A4BE6] hover:bg-[#143BB8] px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/20 transition-all focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/50 focus:ring-offset-2 disabled:opacity-50 hover:-translate-y-0.5"
          >
            {savingAction === "save" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>حفظ المهمة</span>
          </button>
        </div>
      </div>

      {/* معالج توزيع الميزانية */}
      {showBudgetWizardButton && (
        <BudgetWizardModal
          open={showBudgetWizard}
          onClose={() => setShowBudgetWizard(false)}
          onConfirm={(distribution) =>
            setForm((prev) => ({ ...prev, budgetDistribution: distribution }))
          }
          cost={form.cost ?? 0}
          currency={form.currency || defaultCurrency}
          initialDistribution={form.budgetDistribution}
        />
      )}

      {/* تأكيد الإغلاق عند وجود تغييرات غير محفوظة */}
      <ConfirmDialog
        open={showUnsavedConfirm}
        onCancel={() => setShowUnsavedConfirm(false)}
        onConfirm={() => {
          setShowUnsavedConfirm(false);
          onClose();
        }}
        title="تجاهل التغييرات غير المحفوظة؟"
        message="لديك بيانات لم يتم حفظها في النموذج. هل تريد إغلاق النافذة وتجاهل التغييرات؟"
        confirmLabel="تجاهل وإغلاق"
        cancelLabel="العودة للتعديل"
        variant="warning"
        primaryAction="cancel"
      />
    </div>
  );
};

export default TaskFormModal;
