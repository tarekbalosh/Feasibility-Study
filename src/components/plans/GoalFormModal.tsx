import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Target } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import {
  useSourceFilterConfig,
  cleanCustomSourceText,
  deduplicateCustomSources,
} from '@/components/ui/filters';
import { useDepartments } from '@/hooks/useDepartments';
import { formatNumber } from '@/utils/formatters';
import { SourceSelect, CUSTOM_SOURCE_MAX_LENGTH } from '@/components/plans/SourceSelect';
import type { UnifiedGoalItem, UnifiedPlanOption } from '@/services/goalsTasks.service';

export { CUSTOM_SOURCE_MAX_LENGTH };

export interface GoalFormPayload {
  title: string;
  planId?: string;
  newPlanName?: string;
  departmentId?: string | null;
  source: string;
  sourceType: 'tool' | 'management' | 'kpi' | 'custom';
  toolSlug: string | null;
  referenceType: string;
  referenceDetail: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  weight?: number;
}

export interface GoalFormInitialData {
  id?: string;
  title?: string;
  planId?: string;
  departmentId?: string | null;
  departmentName?: string | null;
  source?: string;
  sourceType?: string | null;
  toolSlug?: string | null;
  referenceType?: string | null;
  referenceDetail?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  weight?: number | null;
}

export interface GoalFormFixedPlan {
  id: string;
  name: string;
  departmentId?: string | null;
  departmentName?: string | null;
}

export interface GoalFormModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (data: GoalFormPayload, keepOpen: boolean) => Promise<void> | void;
  initialGoal?: UnifiedGoalItem | GoalFormInitialData | null;
  /** توافقي مع الاستدعاءات السابقة */
  initialData?: GoalFormInitialData | null;
  /** قائمة الخطط للاختيار منها (في صفحة إدارة الأهداف) */
  plans?: UnifiedPlanOption[];
  /** خطة محددة مسبقاً (في صفحة تفاصيل الخطة التشغيلية) */
  fixedPlan?: GoalFormFixedPlan | null;
  /** قائمة الأقسام (اختياري — يُجلب تلقائياً عند عدم التمرير) */
  departments?: Array<{ id: string; name: string }>;
  defaultDepartmentName?: string;
  defaultSource?: string;
}

export const GoalFormModal: React.FC<GoalFormModalProps> = ({
  open,
  onClose,
  onSave,
  initialGoal,
  initialData,
  plans = [],
  fixedPlan = null,
  departments: departmentsProp,
  defaultDepartmentName,
  defaultSource = 'management',
}) => {
  const effectiveInitial = initialGoal ?? initialData ?? null;
  const isEditing = Boolean(effectiveInitial?.id);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const { customSources: workspaceCustomSources } = useSourceFilterConfig({
    includeCustomOption: false,
  });
  const { data: fetchedDepartments = [] } = useDepartments();

  const departments = useMemo(() => {
    const raw =
      departmentsProp && departmentsProp.length > 0
        ? departmentsProp
        : Array.isArray(fetchedDepartments)
          ? (fetchedDepartments as Array<{ id: string; name: string }>)
          : [];
    return raw.filter((d) => Boolean(d?.id && d?.name && d.name.trim() !== '' && d.name.trim() !== '—'));
  }, [departmentsProp, fetchedDepartments]);

  const editablePlans = useMemo(
    () => plans.filter((p) => p.canEditContent),
    [plans]
  );

  // مراجع مخصصة أُضيفت خلال الجلسة الحالية (مثل «حفظ وإضافة هدف آخر»)
  const [sessionCustomSources, setSessionCustomSources] = useState<string[]>([]);
  const savedCustomSources = useMemo(
    () => deduplicateCustomSources([...workspaceCustomSources, ...sessionCustomSources]),
    [workspaceCustomSources, sessionCustomSources]
  );

  const [title, setTitle] = useState('');
  const [planId, setPlanId] = useState('');
  const [createNewPlanMode, setCreateNewPlanMode] = useState(false);
  const [newPlanName, setNewPlanName] = useState('');
  const [source, setSource] = useState(defaultSource);
  const [customLabel, setCustomLabel] = useState('');
  const [isCustomInput, setIsCustomInput] = useState(false);
  const [departmentId, setDepartmentId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savingMode, setSavingMode] = useState<'save' | 'saveAndAdd' | null>(null);

  const titleInputRef = useRef<HTMLInputElement>(null);

  // تهيئة القيم عند فتح النافذة
  useEffect(() => {
    if (!open) return;

    if (effectiveInitial) {
      setTitle(effectiveInitial.title || '');
      setPlanId(fixedPlan?.id || effectiveInitial.planId || '');
      setCreateNewPlanMode(false);
      setNewPlanName('');

      const initSourceType = (effectiveInitial.sourceType || '').toLowerCase();
      const initRefType = (effectiveInitial.referenceType || '').toLowerCase();
      const initSource = (effectiveInitial.source || '').toLowerCase();

      if (initSourceType === 'custom' || initRefType === 'custom' || initSource === 'custom') {
        // في وضع التعديل لهدف مرجعه مخصص يُعرض الحقل مباشرة كحقل نصي بالاسم المحفوظ مع زر العودة للقائمة
        const cleaned = cleanCustomSourceText(effectiveInitial.referenceDetail);
        setSource('custom');
        setCustomLabel(cleaned);
        setIsCustomInput(true);
      } else if (
        initSourceType === 'management' ||
        initRefType === 'management' ||
        initRefType === 'need' ||
        initSource === 'management'
      ) {
        setSource('management');
        setCustomLabel('');
        setIsCustomInput(false);
      } else if (initSourceType === 'kpi' || initRefType === 'kpi' || initSource === 'kpi') {
        setSource('kpi');
        setCustomLabel('');
        setIsCustomInput(false);
      } else {
        setSource(effectiveInitial.toolSlug || effectiveInitial.source || effectiveInitial.referenceType || defaultSource);
        setCustomLabel('');
        setIsCustomInput(false);
      }

      // مطابقة القسم من departmentId أو من اسم الإدارة المحفوظ
      let initDeptId = effectiveInitial.departmentId || '';
      if (!initDeptId && effectiveInitial.referenceDetail) {
        const matched = departments.find(
          (d) => d.name.trim().toLowerCase() === effectiveInitial.referenceDetail!.trim().toLowerCase()
        );
        if (matched) initDeptId = matched.id;
      }
      setDepartmentId(initDeptId);
      setStartDate(effectiveInitial.startDate ? effectiveInitial.startDate.slice(0, 10) : '');
      setDueDate(effectiveInitial.dueDate ? effectiveInitial.dueDate.slice(0, 10) : '');
    } else {
      setTitle('');
      const firstPlan = fixedPlan || editablePlans[0] || plans[0];
      setPlanId(firstPlan?.id || '');
      setCreateNewPlanMode(!fixedPlan && editablePlans.length === 0 && plans.length === 0);
      setNewPlanName('');
      setSource(defaultSource);
      setCustomLabel('');
      setIsCustomInput(false);

      let defaultDeptId = firstPlan?.departmentId || '';
      if (!defaultDeptId && defaultDepartmentName) {
        const matched = departments.find(
          (d) => d.name.trim().toLowerCase() === defaultDepartmentName.trim().toLowerCase()
        );
        if (matched) defaultDeptId = matched.id;
      }
      if (!defaultDeptId && defaultSource === 'management' && departments.length > 0) {
        defaultDeptId = departments[0].id;
      }
      setDepartmentId(defaultDeptId);
      setStartDate('');
      setDueDate('');
    }

    setErrors({});
    setSavingMode(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, effectiveInitial?.id, fixedPlan?.id]);

  // إغلاق النافذة بـ Escape (فقط إن لم يعترضها SourceSelect)
  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !savingMode) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [open, savingMode, onClose]);

  if (!open) return null;

  const isManagement = source === 'management';
  const isKpi = source === 'kpi';
  const isCustom = source === 'custom' || isCustomInput;

  const handleSourceChange = (next: {
    source: string;
    customLabel: string;
    isCustomInput: boolean;
  }) => {
    setSource(next.source);
    setCustomLabel(next.customLabel);
    setIsCustomInput(next.isCustomInput);

    setErrors((p) => {
      const copy = { ...p };
      delete copy.source;
      if (next.source !== 'management') delete copy.departmentId;
      return copy;
    });

    if (next.source === 'management' && !departmentId) {
      const matchedPlan = fixedPlan || plans.find((p) => p.id === planId);
      const fallbackDept = matchedPlan?.departmentId || departments[0]?.id || '';
      if (fallbackDept) setDepartmentId(fallbackDept);
    }
  };

  const triggerSave = async (keepOpen: boolean) => {
    if (savingMode) return;

    const nextErrors: Record<string, string> = {};

    if (!title.trim()) {
      nextErrors.title = 'نص الهدف مطلوب.';
    }

    if (!fixedPlan) {
      if (createNewPlanMode) {
        if (!newPlanName.trim()) {
          nextErrors.planId = 'اسم الخطة الجديدة مطلوب.';
        }
      } else if (!planId) {
        nextErrors.planId = 'الخطة التابع لها الهدف مطلوبة.';
      }
    }

    let cleanedCustom = '';
    if (isCustom) {
      cleanedCustom = cleanCustomSourceText(customLabel);
      if (!cleanedCustom) {
        nextErrors.source = 'اسم المرجع المخصص مطلوب.';
      } else if (cleanedCustom.length > CUSTOM_SOURCE_MAX_LENGTH) {
        nextErrors.source = `يجب ألا يتجاوز اسم المرجع المخصص ${formatNumber(CUSTOM_SOURCE_MAX_LENGTH)} حرفاً.`;
      }
    } else if (!source) {
      nextErrors.source = 'مرجع الهدف مطلوب.';
    }

    if (isManagement && departments.length > 0 && !departmentId) {
      nextErrors.departmentId = 'يرجى اختيار الإدارة / القسم.';
    }

    if (startDate && dueDate && new Date(dueDate) < new Date(startDate)) {
      nextErrors.dueDate = 'تاريخ النهاية يجب أن يكون بعد تاريخ البداية أو مساوياً له.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    // منع التكرار غير الحساس لحالة الأحرف للمراجع المخصصة على مستوى مساحة العمل
    if (isCustom) {
      const existingMatch = savedCustomSources.find(
        (s) => s.toLowerCase() === cleanedCustom.toLowerCase()
      );
      if (existingMatch) {
        cleanedCustom = existingMatch;
      }
    }

    const sourceType: 'tool' | 'management' | 'kpi' | 'custom' = isCustom
      ? 'custom'
      : isManagement
        ? 'management'
        : isKpi
          ? 'kpi'
          : 'tool';
    const toolSlug = sourceType === 'tool' ? source : null;
    const referenceType = sourceType === 'tool' ? source : sourceType;

    const selectedDept = departments.find((d) => d.id === departmentId);

    // اشتقاق تفصيل المرجع تلقائياً:
    // - الإدارة: يُشتق من الإدارة / القسم المختار
    // - مخصص: اسم المرجع المخصص
    // - غير ذلك: الحفاظ على التفصيل السابق عند التعديل فقط
    let finalDetail: string | null = null;
    if (sourceType === 'custom') {
      finalDetail = cleanedCustom;
    } else if (sourceType === 'management') {
      finalDetail = selectedDept?.name || defaultDepartmentName || 'الإدارة';
    } else if (
      isEditing &&
      effectiveInitial &&
      (effectiveInitial.sourceType === sourceType || effectiveInitial.source === source)
    ) {
      finalDetail = effectiveInitial.referenceDetail ?? null;
    }

    const payload: GoalFormPayload = {
      title: title.trim(),
      planId: fixedPlan ? fixedPlan.id : createNewPlanMode ? undefined : planId,
      newPlanName: !fixedPlan && createNewPlanMode ? newPlanName.trim() : undefined,
      departmentId: departmentId || null,
      source: sourceType === 'custom' ? 'custom' : source,
      sourceType,
      toolSlug,
      referenceType,
      referenceDetail: finalDetail,
      startDate: startDate || null,
      dueDate: dueDate || null,
    };

    setSavingMode(keepOpen ? 'saveAndAdd' : 'save');
    try {
      await onSave(payload, keepOpen);

      if (sourceType === 'custom' && cleanedCustom) {
        setSessionCustomSources((prev) => deduplicateCustomSources([...prev, cleanedCustom]));
      }

      if (keepOpen) {
        // الاحتفاظ بالخطة والمرجع (بما فيه المرجع المخصص) والإدارة / القسم، ومسح نص الهدف والتواريخ فقط
        setTitle('');
        setStartDate('');
        setDueDate('');
        if (sourceType === 'custom' && cleanedCustom) {
          setSource('custom');
          setCustomLabel(cleanedCustom);
          setIsCustomInput(false);
        }
        setErrors({});
        window.setTimeout(() => titleInputRef.current?.focus(), 30);
      } else {
        onClose();
      }
    } finally {
      setSavingMode(null);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-[2px] overflow-y-auto"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !savingMode) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="goal-form-modal-title"
        className="w-full max-w-[440px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[calc(100dvh-2rem)]"
      >
        {/* Header (مدمج وناعم) */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-brand-blue-light text-brand-blue flex items-center justify-center border border-brand-blue-border shrink-0">
              <Target size={15} />
            </span>
            <h3 id="goal-form-modal-title" className="text-sm font-bold text-slate-900">
              {isEditing ? 'تعديل الهدف' : 'إضافة هدف جديد'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(savingMode)}
            aria-label="إغلاق"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            triggerSave(false);
          }}
          className="p-4 space-y-3 overflow-y-auto"
          noValidate
        >
          {/* 1. نص الهدف (إلزامي) */}
          <Input
            ref={titleInputRef}
            label="نص الهدف *"
            placeholder="مثال: زيادة الحصة السوقية بنسبة 20%"
            value={title}
            error={errors.title}
            required
            className="py-2 text-[13px]"
            onChange={(e) => {
              setTitle(e.target.value);
              if (errors.title) setErrors((p) => ({ ...p, title: '' }));
            }}
          />

          {/* 2. الخطة التشغيلية (إلزامي، مع "+ إنشاء خطة جديدة") */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label htmlFor="goal-plan-select" className="text-xs font-semibold text-slate-700">
                الخطة التشغيلية *
              </label>
              {!isEditing && !fixedPlan && (
                <button
                  type="button"
                  onClick={() => {
                    setCreateNewPlanMode((v) => !v);
                    setErrors((p) => ({ ...p, planId: '' }));
                  }}
                  className="text-[11px] font-semibold text-brand-blue hover:text-brand-blue-hover transition-colors"
                >
                  {createNewPlanMode ? 'اختيار من الخطط الحالية' : '+ إنشاء خطة جديدة'}
                </button>
              )}
            </div>

            {fixedPlan ? (
              <div className="w-full h-9 flex items-center px-3 border border-slate-200 rounded-lg text-[13px] text-slate-700 bg-slate-50 font-medium truncate">
                {fixedPlan.name}
                {fixedPlan.departmentName ? ` (${fixedPlan.departmentName})` : ''}
              </div>
            ) : createNewPlanMode ? (
              <Input
                placeholder="أدخل اسم الخطة التشغيلية الجديدة..."
                value={newPlanName}
                error={errors.planId}
                className="py-2 text-[13px]"
                onChange={(e) => {
                  setNewPlanName(e.target.value);
                  if (errors.planId) setErrors((p) => ({ ...p, planId: '' }));
                }}
              />
            ) : (
              <>
                <select
                  id="goal-plan-select"
                  value={planId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPlanId(nextId);
                    const matched = plans.find((p) => p.id === nextId);
                    if (matched?.departmentId && !departmentId) {
                      setDepartmentId(matched.departmentId);
                    }
                    if (errors.planId) setErrors((p) => ({ ...p, planId: '' }));
                  }}
                  className="w-full h-9 px-3 border border-line rounded-lg text-[13px] text-ink bg-surface focus:outline-none focus:ring-[3px] focus:ring-brand-blue-light focus:border-brand-blue"
                >
                  <option value="">اختر الخطة التشغيلية...</option>
                  {(editablePlans.length > 0 ? editablePlans : plans).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.departmentName ? `(${p.departmentName})` : ''}
                    </option>
                  ))}
                </select>
                {errors.planId && (
                  <span className="text-[11px] text-red-600 font-medium">{errors.planId}</span>
                )}
              </>
            )}
          </div>

          {/* 3. صف واحد بعمودين متساويين: مرجع الهدف + الإدارة / القسم */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <SourceSelect
              id="goal-source-field"
              source={source}
              customLabel={customLabel}
              isCustomInput={isCustomInput}
              onChange={handleSourceChange}
              extraCustomSources={sessionCustomSources}
              label="مرجع الهدف *"
              required
              error={errors.source}
              disabled={Boolean(savingMode)}
              autoFocusCustom={!isEditing}
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="goal-department-select" className="text-xs font-semibold text-slate-700">
                {isManagement ? 'الإدارة / القسم *' : 'الإدارة / القسم'}
              </label>
              <select
                id="goal-department-select"
                value={departmentId}
                required={isManagement && departments.length > 0}
                disabled={Boolean(savingMode)}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  if (errors.departmentId) setErrors((p) => ({ ...p, departmentId: '' }));
                }}
                className={`w-full h-9 px-3 border rounded-lg text-[13px] text-ink bg-surface focus:outline-none focus:ring-[3px] focus:ring-brand-blue-light focus:border-brand-blue ${
                  errors.departmentId ? 'border-red-400' : 'border-slate-200'
                }`}
              >
                {departments.length === 0 ? (
                  <option value="">{isManagement ? 'الإدارة' : 'بدون قسم محدد'}</option>
                ) : (
                  <>
                    <option value="">
                      {isManagement ? 'اختر الإدارة / القسم...' : 'بدون قسم محدد'}
                    </option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </>
                )}
              </select>
              {errors.departmentId && (
                <span className="text-[11px] text-red-600 font-medium">{errors.departmentId}</span>
              )}
            </div>
          </div>

          {/* 4. تاريخ البداية والنهاية (اختياري) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              type="date"
              label="تاريخ البداية"
              value={startDate}
              className="py-1.5 text-[13px]"
              onChange={(e) => {
                setStartDate(e.target.value);
                if (errors.dueDate) setErrors((p) => ({ ...p, dueDate: '' }));
              }}
            />
            <Input
              type="date"
              label="تاريخ النهاية"
              value={dueDate}
              error={errors.dueDate}
              className="py-1.5 text-[13px]"
              onChange={(e) => {
                setDueDate(e.target.value);
                if (errors.dueDate) setErrors((p) => ({ ...p, dueDate: '' }));
              }}
            />
          </div>

          {/* 5. أزرار الحفظ والإلغاء */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={Boolean(savingMode)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200/80 transition-colors"
            >
              إلغاء
            </button>
            {!isEditing && (
              <button
                type="button"
                disabled={Boolean(savingMode)}
                onClick={() => triggerSave(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-brand-blue bg-brand-blue-light border border-brand-blue-border hover:bg-indigo-100 disabled:opacity-60 transition-colors"
              >
                {savingMode === 'saveAndAdd' && <Loader2 size={13} className="animate-spin" />}
                <span>حفظ وإضافة آخر</span>
              </button>
            )}
            <button
              type="submit"
              disabled={Boolean(savingMode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-brand-blue hover:bg-brand-blue-hover disabled:opacity-60 transition-colors shadow-sm"
            >
              {savingMode === 'save' && <Loader2 size={13} className="animate-spin" />}
              <span>حفظ</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return isMounted ? createPortal(modalContent, document.body) : null;
};

export default GoalFormModal;
