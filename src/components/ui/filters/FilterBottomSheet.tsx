import React, { useState, useEffect, useMemo } from 'react';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Check,
  ChevronDown,
  Search,
} from 'lucide-react';
import {
  FilterItemConfig,
  FilterValues,
  FilterValue,
  DateRangeValue,
} from './types';
import { FilterMultiSelect } from './FilterMultiSelect';
import { DateRangeFilter } from './DateRangeFilter';
import { formatNumber } from '@/utils/formatters';

export interface FilterBottomSheetProps {
  filters: FilterItemConfig[];
  values: FilterValues;
  onChange: (key: string, value: FilterValue) => void;
  onClearAll: () => void;
  activeCount: number;
  className?: string;
}

/** حساب عدد الفلاتر النشطة داخل كائن القيم */
function countActiveValues(vals: FilterValues): number {
  let count = 0;
  Object.values(vals).forEach((val) => {
    if (val === undefined || val === null || val === '') return;
    if (Array.isArray(val)) {
      if (val.length > 0) count++;
    } else if (typeof val === 'object') {
      const range = val as DateRangeValue;
      if (range.from || range.to) count++;
    } else {
      count++;
    }
  });
  return count;
}

/**
 * قسم اختيار داخل ورقة الفلاتر للجوال:
 * - للخيارات القصيرة (≤ 5): أزرار (Chips) واضحة ومباشرة بضغطة واحدة.
 * - للخيارات الطويلة (> 5): بطاقة قابلة للتوسيع بعرض كامل مع بحث داخلي
 *   دون قوائم منبثقة عائمة قد تنقطع داخل التمرير.
 */
const MobileSelectSection: React.FC<{
  filter: FilterItemConfig;
  value: string;
  onChange: (val: string) => void;
}> = ({ filter, value, onChange }) => {
  const options = filter.options || [];
  const allLabel = filter.isAllOptionLabel || 'الكل';
  const Icon = filter.icon;
  const selectedOption = options.find((o) => o.value === value);
  const hasValue = Boolean(value && value !== '');

  const isPillMode = options.length <= 5;
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query]);

  if (isPillMode) {
    return (
      <div className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {Icon && (
              <span
                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                  hasValue
                    ? 'bg-indigo-100 text-indigo-600'
                    : 'bg-white border border-slate-200 text-slate-500'
                }`}
              >
                <Icon size={14} />
              </span>
            )}
            <span className="text-sm font-bold text-slate-800">{filter.label}</span>
          </div>
          {hasValue && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 px-1.5 py-0.5 rounded"
            >
              إعادة تعيين
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange('')}
            aria-pressed={!hasValue}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
              !hasValue
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
            }`}
          >
            {!hasValue && <Check size={13} className="shrink-0" />}
            <span>{allLabel}</span>
          </button>

          {options.map((opt) => {
            const isSelected = value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange(isSelected ? '' : opt.value)}
                aria-pressed={isSelected}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                {opt.dotColor && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isSelected ? 'ring-2 ring-white/80' : ''
                    }`}
                    style={{ backgroundColor: opt.dotColor }}
                  />
                )}
                <span>{opt.label}</span>
                {isSelected && <Check size={13} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // للخيارات الكثيرة (> 5): قائمة قابلة للتوسيع داخل الورقة بدون قصّ (clipping)
  return (
    <div
      className={`rounded-2xl border transition-colors overflow-hidden ${
        hasValue
          ? 'border-indigo-300 bg-indigo-50/30'
          : 'border-slate-200/90 bg-slate-50/60'
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-right"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                hasValue
                  ? 'bg-indigo-100 text-indigo-600'
                  : 'bg-white border border-slate-200 text-slate-500'
              }`}
            >
              <Icon size={15} />
            </span>
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-500">{filter.label}</div>
            <div
              className={`text-sm font-bold truncate mt-0.5 ${
                hasValue ? 'text-indigo-700' : 'text-slate-800'
              }`}
            >
              {hasValue ? selectedOption?.label || value : allLabel}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasValue && (
            <span className="w-2 h-2 rounded-full bg-indigo-600" aria-hidden="true" />
          )}
          <ChevronDown
            size={18}
            className={`text-slate-400 transition-transform duration-200 ${
              expanded ? 'rotate-180 text-indigo-600' : ''
            }`}
          />
        </div>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-1 border-t border-slate-200/70 bg-white space-y-2">
          {/* حقل بحث داخل الخيارات */}
          <div className="relative flex items-center mt-1.5">
            <Search
              size={15}
              className="absolute right-3 text-slate-400 pointer-events-none"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`ابحث في ${filter.label}...`}
              className="w-full h-10 pr-9 pl-8 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute left-2.5 text-slate-400 hover:text-slate-600 p-1"
                aria-label="مسح البحث"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-100">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setExpanded(false);
                setQuery('');
              }}
              className={`w-full px-3 py-2.5 text-right text-sm flex items-center justify-between gap-2 transition-colors ${
                !hasValue
                  ? 'bg-indigo-50 text-indigo-700 font-bold'
                  : 'text-slate-700 hover:bg-slate-50 font-medium'
              }`}
            >
              <span>{allLabel}</span>
              {!hasValue && <Check size={16} className="text-indigo-600 shrink-0" />}
            </button>

            {filteredOptions.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                لا توجد نتائج مطابقة
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = value === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setExpanded(false);
                      setQuery('');
                    }}
                    className={`w-full px-3 py-2.5 text-right text-sm flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 text-indigo-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {opt.dotColor && (
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: opt.dotColor }}
                        />
                      )}
                      {opt.initials && !opt.avatar && (
                        <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                          {opt.initials}
                        </span>
                      )}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && <Check size={16} className="text-indigo-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const FilterBottomSheet: React.FC<FilterBottomSheetProps> = ({
  filters = [],
  values,
  onChange,
  onClearAll,
  activeCount,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  // نسخة محلية للتعديلات قبل الضغط على "تطبيق الفلاتر"
  const [tempValues, setTempValues] = useState<FilterValues>(values);

  useEffect(() => {
    if (isOpen) {
      setTempValues(values);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, values]);

  const draftActiveCount = useMemo(() => countActiveValues(tempValues), [tempValues]);

  const handleTempChange = (key: string, val: FilterValue) => {
    setTempValues((prev) => ({ ...prev, [key]: val }));
  };

  const handleApply = () => {
    Object.entries(tempValues).forEach(([k, v]) => {
      onChange(k, v);
    });
    setIsOpen(false);
  };

  const handleClear = () => {
    setTempValues({});
    onClearAll();
    setIsOpen(false);
  };

  if (filters.length === 0) return null;

  return (
    <div className={`md:hidden ${className}`} dir="rtl">
      {/* زر فتح الفلاتر على الجوال — واضح وبارز وسهل النقر */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="فتح خيارات التصفية والفلاتر"
        className={`h-10 px-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-xs shrink-0 select-none w-full ${
          activeCount > 0
            ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
            : 'bg-indigo-50/90 border-indigo-200 text-indigo-700 hover:bg-indigo-100/80'
        }`}
      >
        <SlidersHorizontal
          size={16}
          className={activeCount > 0 ? 'text-white' : 'text-indigo-600'}
        />
        <span>تصفية النتائج</span>
        {activeCount > 0 && (
          <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-white text-indigo-700 text-xs font-bold tabular-nums flex items-center justify-center">
            {formatNumber(activeCount)}
          </span>
        )}
      </button>

      {/* Bottom Sheet Backdrop & Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] transition-opacity"
            onClick={() => setIsOpen(false)}
          />

          {/* Drawer content */}
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تصفية النتائج"
            className="relative z-10 w-full max-h-[88vh] bg-white rounded-t-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
            dir="rtl"
          >
            {/* Top Drag Handle */}
            <div className="pt-3 pb-1 flex justify-center shrink-0">
              <span className="w-12 h-1.5 rounded-full bg-slate-300" />
            </div>

            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <SlidersHorizontal size={18} />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">
                    تصفية النتائج
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {draftActiveCount > 0
                      ? `تم اختيار ${formatNumber(draftActiveCount)} فلتر`
                      : 'اختر معايير التصفية المطلوبة'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="إغلاق نافذة الفلاتر"
                className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Filter Items (Scrollable Body) */}
            <div className="p-4 overflow-y-auto space-y-3 flex-1 min-h-0">
              {filters.map((f) => {
                if (f.type === 'select') {
                  return (
                    <MobileSelectSection
                      key={f.key}
                      filter={f}
                      value={(tempValues[f.key] as string) || ''}
                      onChange={(v) => handleTempChange(f.key, v)}
                    />
                  );
                }

                if (f.type === 'multi-select') {
                  return (
                    <div
                      key={f.key}
                      className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-3.5 space-y-2"
                    >
                      <label className="text-sm font-bold text-slate-800 block">
                        {f.label}
                      </label>
                      <FilterMultiSelect
                        label={f.label}
                        values={(tempValues[f.key] as string[]) || []}
                        onChange={(v) => handleTempChange(f.key, v)}
                        options={f.options || []}
                        icon={f.icon}
                        placeholder={f.placeholder}
                        className="w-full"
                      />
                    </div>
                  );
                }

                if (f.type === 'date-range') {
                  return (
                    <div
                      key={f.key}
                      className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-3.5 space-y-2"
                    >
                      <label className="text-sm font-bold text-slate-800 block">
                        {f.label}
                      </label>
                      <DateRangeFilter
                        label={f.label}
                        value={(tempValues[f.key] as DateRangeValue) || {}}
                        onChange={(v) => handleTempChange(f.key, v)}
                        className="w-full"
                      />
                    </div>
                  );
                }

                return null;
              })}
            </div>

            {/* Bottom Sticky Action Footer */}
            <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-200/80 bg-white flex items-center gap-3 shrink-0 shadow-[0_-4px_12px_rgba(15,23,42,0.05)]">
              <button
                type="button"
                onClick={handleClear}
                disabled={draftActiveCount === 0 && activeCount === 0}
                className="flex-1 h-12 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-bold text-sm hover:bg-slate-100 disabled:opacity-45 transition-colors flex items-center justify-center gap-1.5"
              >
                <RotateCcw size={15} />
                <span>مسح الكل</span>
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="flex-[2] h-12 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition-colors shadow-sm flex items-center justify-center gap-2"
              >
                <Check size={17} />
                <span>
                  {draftActiveCount > 0
                    ? `تطبيق الفلاتر (${formatNumber(draftActiveCount)})`
                    : 'تطبيق الفلاتر'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FilterBottomSheet;
