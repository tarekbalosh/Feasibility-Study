import React from 'react';
import { RotateCcw } from 'lucide-react';
import { formatNumber } from '@/utils/formatters';

export interface ClearFiltersProps {
  onClear: () => void;
  hasActiveFilters: boolean;
  activeCount?: number;
  className?: string;
  label?: string;
}

export const ClearFilters: React.FC<ClearFiltersProps> = ({
  onClear,
  hasActiveFilters,
  activeCount = 0,
  className = '',
  label = 'مسح الفلاتر',
}) => {
  return (
    <button
      type="button"
      onClick={onClear}
      disabled={!hasActiveFilters}
      aria-disabled={!hasActiveFilters}
      tabIndex={hasActiveFilters ? 0 : -1}
      className={`inline-flex items-center justify-center gap-1.5 h-[44px] min-w-[132px] px-3.5 rounded-xl text-xs font-semibold border transition-[color,background-color,border-color,opacity] duration-150 shadow-xs shrink-0 select-none ${hasActiveFilters
          ? 'text-rose-600 bg-rose-50/80 hover:bg-rose-100 border-rose-200/80 opacity-100 cursor-pointer'
          : 'text-slate-400 bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed pointer-events-none'
        } ${className}`}
      title={label}
      dir="rtl"
    >
      <RotateCcw size={13} className="shrink-0" />
      <span className="tabular-nums whitespace-nowrap">
        {label}
        <span className={hasActiveFilters && activeCount > 0 ? 'inline' : 'invisible'}>
          {' '}
          ({formatNumber(Math.max(1, activeCount))})
        </span>
      </span>
    </button>
  );
};

export default ClearFilters;
