import React, { useMemo, useRef, useCallback } from 'react';
import { Loader2 } from 'lucide-react';
import {
  FilterBarProps,
  FilterItemConfig,
  FilterValue,
  DateRangeValue,
} from './types';
import { SearchInput } from './SearchInput';
import { FilterSelect } from './FilterSelect';
import { formatNumber } from '@/utils/formatters';
import { FilterMultiSelect } from './FilterMultiSelect';
import { DateRangeFilter } from './DateRangeFilter';
import { formatRangeLabelFromIso } from './dateRangeUtils';
import { FilterChip } from './FilterChip';
import { ClearFilters } from './ClearFilters';
import { FilterBottomSheet } from './FilterBottomSheet';

export const FilterBar: React.FC<FilterBarProps> = ({
  filters = [],
  values = {},
  onChange,
  onClearAll,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'ابحث...',
  showSearch = true,
  totalResults,
  resultsLabel = 'نتيجة',
  isLoading = false,
  showChips = true,
  extraActions,
  compact = false,
  leadingSlot,
  className = '',
}) => {
  // عدد الفلاتر النشطة داخل قائمة الفلاتر فقط (بدون نص البحث) لعرضه على زر الفلاتر في الجوال
  const sheetActiveCount = useMemo(() => {
    let count = 0;
    Object.values(values).forEach((val) => {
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
  }, [values]);

  // Calculate active filter count (including search)
  const activeCount = useMemo(() => {
    return sheetActiveCount + (searchValue && searchValue.trim() !== '' ? 1 : 0);
  }, [sheetActiveCount, searchValue]);

  const hasActiveFilters = activeCount > 0;

  // Collect active chips for rendering
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; display: string }[] = [];

    filters.forEach((filter) => {
      const val = values[filter.key];
      if (val === undefined || val === null || val === '') return;

      if (filter.type === 'select') {
        const opt = filter.options?.find((o) => o.value === val);
        chips.push({
          key: filter.key,
          label: filter.label,
          display: opt ? opt.label : String(val),
        });
      } else if (filter.type === 'multi-select') {
        const arr = (val as string[]) || [];
        if (arr.length > 0) {
          const names = arr
            .map((v) => filter.options?.find((o) => o.value === v)?.label || v)
            .join('، ');
          chips.push({
            key: filter.key,
            label: filter.label,
            display: names,
          });
        }
      } else if (filter.type === 'date-range') {
        const range = val as DateRangeValue;
        if (range.from || range.to) {
          const text = formatRangeLabelFromIso(range.from, range.to);

          chips.push({
            key: filter.key,
            label: filter.label,
            display: text,
          });
        }
      }
    });

    return chips;
  }, [filters, values]);

  const containerRef = useRef<HTMLDivElement>(null);

  const focusAfterClear = useCallback(() => {
    setTimeout(() => {
      const input = containerRef.current?.querySelector('input');
      if (input) {
        input.focus();
      } else {
        containerRef.current?.focus();
      }
    }, 0);
  }, []);

  const handleClearAll = useCallback(() => {
    onClearAll();
    focusAfterClear();
  }, [onClearAll, focusAfterClear]);

  const handleChipRemove = (key: string) => {
    const isLast = activeCount <= 1;
    const filter = filters.find((f) => f.key === key);
    if (!filter) {
      onChange(key, undefined);
      if (isLast) focusAfterClear();
      return;
    }

    if (filter.type === 'multi-select') {
      onChange(key, []);
    } else if (filter.type === 'date-range') {
      onChange(key, {});
    } else {
      onChange(key, '');
    }
    if (isLast) focusAfterClear();
  };

  const renderFilterControl = (filter: FilterItemConfig) => {
    if (filter.type === 'select') {
      return (
        <FilterSelect
          key={filter.key}
          label={filter.label}
          value={values[filter.key] as string}
          onChange={(v) => onChange(filter.key, v)}
          options={filter.options || []}
          icon={filter.icon}
          placeholder={filter.placeholder}
          isAllOptionLabel={filter.isAllOptionLabel}
          searchThreshold={filter.searchThreshold}
          compact={compact}
        />
      );
    }

    if (filter.type === 'multi-select') {
      return (
        <FilterMultiSelect
          key={filter.key}
          label={filter.label}
          values={(values[filter.key] as string[]) || []}
          onChange={(v) => onChange(filter.key, v)}
          options={filter.options || []}
          icon={filter.icon}
          placeholder={filter.placeholder}
          searchThreshold={filter.searchThreshold}
        />
      );
    }

    if (filter.type === 'date-range') {
      return (
        <DateRangeFilter
          key={filter.key}
          label={filter.label}
          value={(values[filter.key] as DateRangeValue) || {}}
          onChange={(v) => onChange(filter.key, v)}
          compact={compact}
        />
      );
    }

    return null;
  };

  if (compact) {
    return (
      <div ref={containerRef} tabIndex={-1} className={`space-y-2.5 outline-none ${className}`} dir="rtl">
        {/* Top Compact Row: Quick Tabs + Search + Mobile Filter Trigger + Results Counter */}
        <div className="flex flex-col md:flex-row md:flex-wrap md:items-center justify-between gap-2.5">
          {leadingSlot && <div className="w-full md:w-auto shrink-0">{leadingSlot}</div>}

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:flex-initial justify-between md:justify-end">
            {showSearch && onSearchChange && (
              <div className="w-full md:w-56 lg:w-64 shrink-0">
                <SearchInput
                  value={searchValue}
                  onChange={onSearchChange}
                  placeholder={searchPlaceholder}
                  compact={true}
                />
              </div>
            )}

            {filters.length > 0 && (
              <FilterBottomSheet
                filters={filters}
                values={values}
                onChange={onChange}
                onClearAll={onClearAll}
                activeCount={sheetActiveCount}
                className="flex-1"
              />
            )}

            {totalResults !== undefined && (
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 bg-slate-100/80 border border-slate-200/70 px-3 h-10 md:h-9 rounded-xl select-none shrink-0 tabular-nums">
                {isLoading ? (
                  <Loader2 size={13} className="animate-spin text-indigo-600 shrink-0" />
                ) : null}
                <span className="whitespace-nowrap">
                  {formatNumber(totalResults)} {resultsLabel}
                </span>
              </div>
            )}

            {extraActions}
          </div>
        </div>

        {/* Single Horizontal Filter Row on Desktop */}
        {filters.length > 0 && (
          <div className="hidden md:flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            {filters.map(renderFilterControl)}
          </div>
        )}

        {/* Active Chips Row — Clear wrapping on mobile, single row on desktop */}
        {showChips && (
          <div className="flex flex-wrap md:flex-nowrap items-center gap-1.5 min-h-[30px] md:h-7 md:overflow-x-auto md:whitespace-nowrap pt-0.5">
            <span className="text-[11px] font-bold text-slate-400 ml-1 shrink-0">
              الفلاتر المطبقة:
            </span>

            {!hasActiveFilters ? (
              <span className="text-[11px] text-slate-400/80 shrink-0">
                لا توجد فلاتر مطبقة
              </span>
            ) : (
              <>
                {searchValue && onSearchChange && (
                  <FilterChip
                    label="البحث"
                    valueDisplay={`"${searchValue}"`}
                    onRemove={() => {
                      const isLast = activeCount <= 1;
                      onSearchChange('');
                      if (isLast) focusAfterClear();
                    }}
                  />
                )}
                {activeChips.map((chip) => (
                  <FilterChip
                    key={chip.key}
                    label={chip.label}
                    valueDisplay={chip.display}
                    onRemove={() => handleChipRemove(chip.key)}
                  />
                ))}
              </>
            )}

            <button
              type="button"
              onClick={handleClearAll}
              disabled={!hasActiveFilters}
              aria-disabled={!hasActiveFilters}
              tabIndex={hasActiveFilters ? 0 : -1}
              className={`text-[11px] font-semibold mr-1 transition-[color,opacity] duration-150 shrink-0 ${
                hasActiveFilters
                  ? 'text-rose-600 hover:underline cursor-pointer opacity-100'
                  : 'text-slate-400 opacity-40 cursor-not-allowed pointer-events-none'
              }`}
            >
              مسح الكل
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} tabIndex={-1} className={`space-y-3 mb-5 outline-none ${className}`} dir="rtl">
      {/* Main Filter Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Search Input */}
        {showSearch && onSearchChange && (
          <div className="w-full sm:w-64 lg:w-72 shrink-0">
            <SearchInput
              value={searchValue}
              onChange={onSearchChange}
              placeholder={searchPlaceholder}
            />
          </div>
        )}

        {/* Desktop Filter Controls (Hidden on Mobile) */}
        <div className="hidden md:flex flex-wrap items-center gap-2">
          {filters.map(renderFilterControl)}
        </div>

        {/* Mobile Bottom Sheet Drawer Button */}
        {filters.length > 0 && (
          <FilterBottomSheet
            filters={filters}
            values={values}
            onChange={onChange}
            onClearAll={onClearAll}
            activeCount={sheetActiveCount}
            className="flex-1"
          />
        )}

        {/* Results Counter & Loading Indicator */}
        {totalResults !== undefined && (
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-500 bg-slate-100/70 border border-slate-200/60 px-3 h-10 min-w-[92px] rounded-xl select-none shrink-0 tabular-nums">
            {isLoading ? (
              <Loader2 size={14} className="animate-spin text-indigo-600 shrink-0" />
            ) : null}
            <span className="whitespace-nowrap">
              {formatNumber(totalResults)} {resultsLabel}
            </span>
          </div>
        )}

        {/* Clear Filters + Extra Actions Slot (Export button, Add button, etc.) */}
        <div className="mr-auto flex items-center gap-2.5 min-h-[44px] shrink-0">
          <ClearFilters
            hasActiveFilters={hasActiveFilters}
            activeCount={activeCount}
            onClear={handleClearAll}
          />
          {extraActions}
        </div>
      </div>

      {/* Active Filter Chips Row — Fixed height & always rendered to prevent layout shift */}
      {showChips && (
        <div className="flex flex-nowrap items-center gap-1.5 h-9 min-h-[36px] overflow-x-auto whitespace-nowrap">
          <span className="text-[11px] font-bold text-slate-400 ml-1 shrink-0">
            الفلاتر المطبقة:
          </span>

          {!hasActiveFilters ? (
            <span className="text-[11px] text-slate-400/80 shrink-0">
              لا توجد فلاتر مطبقة
            </span>
          ) : (
            <>
              {searchValue && onSearchChange && (
                <FilterChip
                  label="البحث"
                  valueDisplay={`"${searchValue}"`}
                  onRemove={() => {
                    const isLast = activeCount <= 1;
                    onSearchChange('');
                    if (isLast) focusAfterClear();
                  }}
                />
              )}

              {activeChips.map((chip) => (
                <FilterChip
                  key={chip.key}
                  label={chip.label}
                  valueDisplay={chip.display}
                  onRemove={() => handleChipRemove(chip.key)}
                />
              ))}
            </>
          )}

          <button
            type="button"
            onClick={handleClearAll}
            disabled={!hasActiveFilters}
            aria-disabled={!hasActiveFilters}
            tabIndex={hasActiveFilters ? 0 : -1}
            className={`text-[11px] font-semibold mr-1 transition-[color,opacity] duration-150 shrink-0 ${hasActiveFilters
                ? 'text-slate-500 hover:text-rose-600 hover:underline cursor-pointer opacity-100'
                : 'text-slate-400 opacity-40 cursor-not-allowed pointer-events-none'
              }`}
          >
            مسح الكل
          </button>
        </div>
      )}
    </div>
  );
};

export default FilterBar;
