import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2, Pencil, Building2 } from 'lucide-react';
import { useUpdateToolRunMeta } from '@/hooks/useToolRuns';
import { useDepartments } from '@/hooks/useDepartments';
import type { ToolRunSummary } from '@/types/toolRun';

export interface EditToolRunModalProps {
  open: boolean;
  run: Pick<ToolRunSummary, 'id' | 'title' | 'summary' | 'department'> | null;
  onClose: () => void;
}

export const EditToolRunModal: React.FC<EditToolRunModalProps> = ({
  open,
  run,
  onClose,
}) => {
  const [mounted, setMounted] = useState(false);
  const { data: departments } = useDepartments();
  const updateMeta = useUpdateToolRunMeta();

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !run) return;
    setTitle(run.title || '');
    setSummary(run.summary || '');
    setDepartmentId(run.department?.id || '');
    setError(null);
  }, [open, run]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !updateMeta.isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, updateMeta.isPending]);

  if (!open || !mounted || !run) return null;

  const deptList: Array<{ id: string; name: string }> = Array.isArray(departments)
    ? departments
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('اسم الخطة / التحليل مطلوب.');
      return;
    }

    setError(null);
    try {
      await updateMeta.mutateAsync({
        id: run.id,
        payload: {
          title: trimmedTitle,
          summary: summary.trim() || null,
          ...(deptList.length > 0 ? { departmentId: departmentId || null } : {}),
        },
      });
      onClose();
    } catch {
      // الخطأ يُعرض تلقائيًا عبر toast في useUpdateToolRunMeta
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[180] flex items-center justify-center p-4"
      dir="rtl"
    >
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] animate-in fade-in duration-150"
        onClick={() => {
          if (!updateMeta.isPending) onClose();
        }}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-toolrun-title"
        className="relative w-full max-w-[440px] max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-[#1A4BE6] flex items-center justify-center shrink-0">
              <Pencil className="w-4 h-4" />
            </div>
            <h2 id="edit-toolrun-title" className="text-base font-bold text-slate-900">
              تعديل بيانات الخطة
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={updateMeta.isPending}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="edit-toolrun-name"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              الاسم / العنوان <span className="text-red-500">*</span>
            </label>
            <input
              id="edit-toolrun-name"
              type="text"
              value={title}
              maxLength={150}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="edit-toolrun-summary"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              الوصف المختصر
            </label>
            <textarea
              id="edit-toolrun-summary"
              rows={3}
              value={summary}
              maxLength={300}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors resize-none"
            />
          </div>

          {deptList.length > 0 && (
            <div>
              <label
                htmlFor="edit-toolrun-dept"
                className="flex items-center gap-1 text-xs font-bold text-slate-700 mb-1.5"
              >
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                القسم
              </label>
              <select
                id="edit-toolrun-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#1A4BE6] focus:outline-none focus:ring-2 focus:ring-[#1A4BE6]/15 transition-colors"
              >
                <option value="">بدون قسم</option>
                {deptList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={updateMeta.isPending}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={updateMeta.isPending}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#1A4BE6] hover:bg-[#143BB8] text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
            >
              {updateMeta.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>حفظ التعديلات</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default EditToolRunModal;
