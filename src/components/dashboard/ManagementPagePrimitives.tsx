import React from 'react';
import {
  Download,
  Plus,
  LayoutGrid,
  Table2,
  Loader2,
  AlertCircle,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  type LucideIcon,
} from 'lucide-react';
import { formatNumber } from '@/utils/formatters';
export { GROUP_BG, GROUP_ACCENTS } from '@/components/plans/sheetHelpers';

// ——————————————————————————————————————————————
// Unified Sheet Design Tokens (مطابقة لتصميم جدول الخطط التشغيلية AllPlansSheet)
// ——————————————————————————————————————————————

export const UNIFIED_TABLE_CLASSES = {
  shell: 'w-full max-w-full overflow-x-auto overflow-y-auto max-h-[72dvh] rounded-xl border border-line bg-surface shadow-sm',
  theadRow: '',
  th: 'bg-brand-navy text-white font-semibold text-xs px-3 py-2.5 border border-white/10 whitespace-nowrap sticky top-0 z-20 text-center',
  tbody: 'text-xs',
  tr: 'hover:brightness-98 transition-all',
  td: 'border border-line px-3 py-2 text-xs text-ink align-middle text-center',
  card: 'bg-surface rounded-xl border border-line p-5 shadow-sm hover:shadow-md hover:border-line-strong transition-all flex flex-col justify-between gap-4',
} as const;

export const UNIFIED_STATUS_STYLES = {
  completed: 'bg-success-light text-emerald-700 border-emerald-200',
  in_progress: 'bg-brand-blue-light text-brand-blue border-brand-blue-border',
  not_started: 'bg-surface-subtle text-ink-secondary border-line',
  overdue: 'bg-danger-light text-red-700 border-red-200',
} as const;

export const UNIFIED_PILL_BASE =
  'inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[11px] font-semibold border';

// ——————————————————————————————————————————————
// 1) Unified Top Action Bar
// ——————————————————————————————————————————————

interface ManagementPageHeaderProps {
  icon: LucideIcon;
  title: string;
  count: number;
  countLabel: string;
  subtitle: string;
  viewMode: 'table' | 'cards';
  onViewModeChange: (mode: 'table' | 'cards') => void;
  onExportExcel: () => void;
  exportDisabled: boolean;
  exporting: boolean;
  addLabel?: string;
  onAdd?: () => void;
}

export const ManagementPageHeader: React.FC<ManagementPageHeaderProps> = ({
  icon: Icon,
  title,
  count,
  countLabel,
  subtitle,
  viewMode,
  onViewModeChange,
  onExportExcel,
  exportDisabled,
  exporting,
  addLabel,
  onAdd,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-surface p-4 sm:p-5 rounded-xl border border-line shadow-sm">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-lg bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center shrink-0">
          <Icon size={22} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-ink">{title}</h2>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-brand-blue-light text-brand-blue border border-brand-blue-border tabular-nums">
              {formatNumber(count)} {countLabel}
            </span>
          </div>
          <p className="text-xs text-ink-secondary mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* View Toggle (Table / Cards) */}
        <div
          className="inline-flex items-center p-1 rounded-lg bg-surface-subtle border border-line"
          role="group"
          aria-label="تبديل طريقة العرض"
        >
          <button
            type="button"
            onClick={() => onViewModeChange('table')}
            aria-pressed={viewMode === 'table'}
            className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              viewMode === 'table'
                ? 'bg-surface text-brand-blue shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Table2 size={14} />
            <span>جدول</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('cards')}
            aria-pressed={viewMode === 'cards'}
            className={`min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
              viewMode === 'cards'
                ? 'bg-surface text-brand-blue shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <LayoutGrid size={14} />
            <span>بطاقات</span>
          </button>
        </div>

        {/* Export to Excel */}
        <button
          type="button"
          onClick={onExportExcel}
          disabled={exporting || exportDisabled}
          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-ink bg-surface border border-line hover:bg-surface-subtle hover:border-line-strong disabled:opacity-50 transition-colors"
        >
          {exporting ? <Loader2 size={15} className="animate-spin text-brand-blue" /> : <Download size={15} className="text-ink-secondary" />}
          <span>تصدير إلى Excel</span>
        </button>

        {/* Primary Add Button */}
        {addLabel && onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-brand-blue hover:bg-brand-blue-hover transition-colors shadow-sm"
          >
            <Plus size={16} />
            <span>{addLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};

// ——————————————————————————————————————————————
// 2) Unified Quick Tabs Bar (نفس التصميم والألوان في كلتا الصفحتين)
// ——————————————————————————————————————————————

export interface QuickTabItem {
  key: string;
  label: string;
  count: number;
  icon: LucideIcon;
  onPrefetch?: () => void;
}

interface ManagementQuickTabsProps {
  ariaLabel: string;
  tabs: QuickTabItem[];
  activeKey: string;
  onChange: (key: string) => void;
  className?: string;
}

export const ManagementQuickTabs: React.FC<ManagementQuickTabsProps> = ({
  ariaLabel,
  tabs,
  activeKey,
  onChange,
  className = '',
}) => {
  return (
    <div
      className={`flex md:inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-surface-subtle border border-line w-full md:w-auto ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeKey === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onMouseEnter={tab.onPrefetch}
            onFocus={tab.onPrefetch}
            onClick={() => onChange(tab.key)}
            className={`flex-1 md:flex-initial min-h-[40px] md:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 md:py-1.5 rounded-md text-xs font-semibold transition-all ${
              isActive
                ? 'bg-surface text-brand-blue shadow-sm'
                : 'text-ink-secondary hover:text-ink hover:bg-surface/60'
            }`}
          >
            <Icon size={13} className={isActive ? 'text-brand-blue' : 'text-ink-muted'} />
            <span>{tab.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                isActive
                  ? 'bg-brand-blue-light text-brand-blue'
                  : 'bg-line/70 text-ink-secondary'
              }`}
            >
              {formatNumber(tab.count)}
            </span>
          </button>
        );
      })}
    </div>
  );
};

// ——————————————————————————————————————————————
// 3) Unified Progress Bar (مطابق لتصميم AllPlansSheet مع دعم السحب في المهام)
// ——————————————————————————————————————————————

interface UnifiedProgressBarProps {
  value: number;
  interactive?: boolean;
  onChange?: (nextVal: number) => void;
  onCommit?: (nextVal: number) => void;
  ariaLabel?: string;
}

export const UnifiedProgressBar: React.FC<UnifiedProgressBarProps> = ({
  value,
  interactive = false,
  onChange,
  onCommit,
  ariaLabel = 'نسبة الإنجاز',
}) => {
  const clamped = Math.min(100, Math.max(0, Number(value) || 0));

  return (
    <div className="flex flex-col items-center gap-1">
      <span className="font-bold text-gray-800 tabular-nums">
        {formatNumber(clamped)}%
      </span>
      <div
        className={`relative w-16 h-2 flex items-center group/progress ${
          interactive ? 'cursor-pointer' : ''
        }`}
        title={interactive ? 'اسحب لتحديث نسبة الإنجاز' : undefined}
      >
        <div className="w-full h-1.5 bg-white/80 rounded-full overflow-hidden ring-1 ring-inset ring-black/10">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-150"
            style={{ width: `${clamped}%` }}
          />
        </div>

        {interactive && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-emerald-600 shadow-xs opacity-0 group-hover/progress:opacity-100 group-focus-within/progress:opacity-100 transition-opacity"
              style={{ insetInlineStart: `calc(${clamped}% - 6px)` }}
            />
            <input
              type="range"
              aria-label={ariaLabel}
              min={0}
              max={100}
              step={5}
              value={clamped}
              onChange={(e) => onChange?.(Number(e.target.value))}
              onMouseUp={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
              onTouchEnd={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
              onKeyUp={(e) => {
                if (
                  [
                    'ArrowLeft',
                    'ArrowRight',
                    'ArrowUp',
                    'ArrowDown',
                    'Home',
                    'End',
                    'PageUp',
                    'PageDown',
                  ].includes(e.key)
                ) {
                  onCommit?.(Number((e.target as HTMLInputElement).value));
                }
              }}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </>
        )}
      </div>
    </div>
  );
};

// ——————————————————————————————————————————————
// 4) Unified Skeleton / Error / Empty / Pagination States
// ——————————————————————————————————————————————

export const ManagementTableSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div
    className="rounded-xl border border-line bg-surface shadow-sm overflow-hidden"
    aria-busy="true"
    aria-label={label}
  >
    <div className="h-10 bg-brand-navy/90" />
    <div className="divide-y divide-line">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div
          key={idx}
          className="grid grid-cols-12 gap-3 px-4 py-3.5 items-center animate-pulse"
        >
          <div className="col-span-3 h-4 bg-slate-200 rounded-md" />
          <div className="col-span-2 h-3.5 bg-slate-100 rounded-md" />
          <div className="col-span-2 h-6 bg-slate-100 rounded-md" />
          <div className="col-span-2 h-3.5 bg-slate-100 rounded-md" />
          <div className="col-span-2 h-3.5 bg-slate-200 rounded-full" />
          <div className="col-span-1 h-4 bg-slate-100 rounded-md" />
        </div>
      ))}
    </div>
  </div>
);

export const ManagementErrorState: React.FC<{
  title: string;
  onRetry: () => void;
}> = ({ title, onRetry }) => (
  <div className="bg-white rounded-2xl border border-rose-200 p-10 text-center flex flex-col items-center">
    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
      <AlertCircle size={22} />
    </div>
    <p className="text-sm font-bold text-slate-900 mb-1">{title}</p>
    <p className="text-xs text-slate-500 mb-4">
      حدث تأخر مؤقت في الاتصال بالخادم. يمكنك إعادة المحاولة دون فقدان الفلاتر الحالية.
    </p>
    <button
      type="button"
      onClick={onRetry}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-brand-blue hover:bg-brand-blue-hover transition-colors"
    >
      <RotateCcw size={14} />
      <span>إعادة المحاولة</span>
    </button>
  </div>
);

export const ManagementEmptyState: React.FC<{
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon: Icon, title, description, actionLabel, onAction }) => (
  <div className="bg-surface rounded-xl border border-line p-12 text-center flex flex-col items-center">
    <div className="w-14 h-14 rounded-xl bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center mb-3">
      <Icon size={26} />
    </div>
    <h3 className="text-base font-semibold text-ink mb-1">{title}</h3>
    <p className="text-xs text-ink-secondary max-w-md mb-5">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-brand-blue hover:bg-brand-blue-hover transition-colors shadow-sm"
      >
        <Plus size={15} />
        <span>{actionLabel}</span>
      </button>
    )}
  </div>
);

export const ManagementPagination: React.FC<{
  page: number;
  totalPages: number;
  pageSize: number;
  totalItems: number;
  itemLabel: string;
  isFetching: boolean;
  isPlaceholderData: boolean;
  onPageChange: (nextPage: number) => void;
}> = ({
  page,
  totalPages,
  pageSize,
  totalItems,
  itemLabel,
  isFetching,
  isPlaceholderData,
  onPageChange,
}) => {
  if (totalPages <= 1) return null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-200/80 shadow-xs text-xs transition-opacity ${
        isPlaceholderData ? 'opacity-60' : 'opacity-100'
      }`}
    >
      <span className="text-slate-500 font-medium tabular-nums">
        عرض {formatNumber((page - 1) * pageSize + 1)}–
        {formatNumber(Math.min(page * pageSize, totalItems))} من أصل{' '}
        {formatNumber(totalItems)} {itemLabel}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1 || isFetching}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 transition-colors"
        >
          <ChevronRight size={14} />
          <span>السابق</span>
        </button>
        <span className="px-2.5 py-1 rounded-md bg-brand-blue-light text-brand-blue border border-brand-blue-border font-semibold tabular-nums">
          {formatNumber(page)} / {formatNumber(totalPages)}
        </span>
        <button
          type="button"
          disabled={page >= totalPages || isFetching}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-50 disabled:opacity-40 transition-colors"
        >
          <span>التالي</span>
          <ChevronLeft size={14} />
        </button>
      </div>
    </div>
  );
};
