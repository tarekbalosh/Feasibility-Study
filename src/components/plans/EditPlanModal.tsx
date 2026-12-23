import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Pencil, Calendar, Building2 } from 'lucide-react';
import { usePlan, useUpdatePlan } from '@/hooks/usePlans';
import { useDepartments } from '@/hooks/useDepartments';

export const PLAN_STATUS_LABELS: Record<string, string> = {
  draft: 'مسودة',
  active: 'نشطة',
  on_hold: 'متوقفة مؤقتًا',
  completed: 'مكتملة',
  archived: 'مؤرشفة',
};

export const PLAN_STATUS_STYLES: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600',
  active: 'bg-emerald-100 text-emerald-700',
  on_hold: 'bg-amber-100 text-amber-700',
  completed: 'bg-blue-100 text-blue-700',
  archived: 'bg-gray-100 text-gray-500',
};

const toDateInput = (value?: string | Date | null): string => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

export interface EditPlanModalProps {
  open: boolean;
  planId: string | null;
  initialPlan?: {
    id?: string;
    name?: string | null;
    description?: string | null;
    status?: string | null;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    department?: { id?: string; name?: string } | null;
    departmentId?: string | null;
  } | null;
  onClose: () => void;
}

export const EditPlanModal: React.FC<EditPlanModalProps> = ({
  open,
  planId,
  initialPlan,
  onClose,
}) => {
  const [mounted, setMounted] = useState(false);
  const needsFetch = Boolean(open && planId && !initialPlan?.status);
  const { data: fetchedPlan, isLoading: isLoadingPlan } = usePlan(
    planId || '',
    needsFetch
  );
  const { data: departments } = useDepartments();
  const updatePlan = useUpdatePlan();

  const sourcePlan = fetchedPlan ?? initialPlan;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('active');
  const [departmentId, setDepartmentId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !sourcePlan) return;
    setName(sourcePlan.name || '');
    setDescription(sourcePlan.description || '');
    setStatus(sourcePlan.status || 'active');
    setDepartmentId(sourcePlan.department?.id || sourcePlan.departmentId || '');
    setStartDate(toDateInput(sourcePlan.startDate));
    setEndDate(toDateInput(sourcePlan.endDate));
    setError(null);
  }, [open, sourcePlan]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !updatePlan.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, updatePlan.isPending]);

  if (!open || !mounted || !planId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('اسم الخطة مطلوب.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      setError('تاريخ نهاية الخطة يجب أن يكون بعد تاريخ بدايتها.');
      return;
    }

    setError(null);
    try {
      await updatePlan.mutateAsync({
        id: planId,
        payload: {
          name: trimmedName,
          description: description.trim() || null,
          status,
          ...(departmentId ? { departmentId } : {}),
          startDate: startDate || null,
          endDate: endDate || null,
        },
      });
      onClose();
    } catch {
      // الخطأ يُعرض تلقائيًا عبر toast في useUpdatePlan
    }
  };

  const deptList: Array<{ id: string; name: string }> = Array.isArray(departments)
    ? departments
    : [];

  return createPortal(
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center p-4"
      dir="rtl"
    >
      {/* خلفية ناعمة */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] animate-in fade-in duration-150"
        onClick={() => {
          if (!updatePlan.isPending) onClose();
        }}
        aria-hidden="true"
      />

      {/* جسم النافذة */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-plan-title"
        className="relative w-full max-w-[460px] max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] animate-in fade-in zoom-in-95 duration-150"
      >
        {/* الترويسة */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#1A4BE6] flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" />
            </div>
            <h2 id="edit-plan-title" className="text-base font-bold text-slate-900">
              تعديل بيانات الخطة
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={updatePlan.isPending}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* النموذج */}
        {needsFetch && isLoadingPlan ? (
          <div className="flex items-center justify-center py-12 gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-[#1A4BE6]" />
            <span>جارٍ تحميل بيانات الخطة...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="edit-plan-name"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                اسم الخطة <span className="text-red-500">*</span>
              </label>
              <input
                id="edit-plan-name"
                type="text"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: خطة النمو للربع الثالث"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="edit-plan-desc"
                className="block text-xs font-bold text-slate-700 mb-1.5"
              >
                الوصف
              </label>
              <textarea
                id="edit-plan-desc"
                rows={3}
                value={description}
                maxLength={2000}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="وصف مختصر لنطاق الخطة وأهدافها..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-plan-status"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  حالة الخطة
                </label>
                <select
                  id="edit-plan-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
                >
                  {Object.entries(PLAN_STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {deptList.length > 0 && (
                <div>
                  <label
                    htmlFor="edit-plan-dept"
                    className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1.5"
                  >
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    القسم
                  </label>
                  <select
                    id="edit-plan-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
                  >
                    {deptList.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-plan-start"
                  className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  تاريخ البداية
                </label>
                <input
                  id="edit-plan-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-plan-end"
                  className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  تاريخ النهاية
                </label>
                <input
                  id="edit-plan-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
                />
              </div>
            </div>

            {/* أزرار الحفظ والإلغاء */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={updatePlan.isPending}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={updatePlan.isPending}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1A4BE6] hover:bg-[#143BB8] text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
              >
                {updatePlan.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>حفظ التعديلات</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
};

export default EditPlanModal;
