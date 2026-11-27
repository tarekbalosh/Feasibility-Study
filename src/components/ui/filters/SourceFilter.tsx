import React, { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { getAvailableTools } from '@/config/tools.registry';
import type { ToolDefinition } from '@/types/tool';
import { useEnabledTools } from '@/hooks/useEnabledTools';
import { useAuth } from '@/context/AuthContext';
import { useCustomGoalSources } from '@/services/goalsTasks.service';
import { FilterSelect, type FilterSelectProps } from './FilterSelect';
import type { FilterItemConfig, FilterOption } from './types';

export const SOURCE_FILTER_LABEL = 'مرجع الهدف';
export const SOURCE_FILTER_ALL_LABEL = 'جميع المراجع';

export function cleanCustomSourceText(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 60).trim();
}

export function deduplicateCustomSources(list: string[]): string[] {
  const seen = new Map<string, string>();
  for (const item of list) {
    const cleaned = cleanCustomSourceText(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) seen.set(key, cleaned);
  }
  return Array.from(seen.values());
}

/** بناء خيارات مرجع الهدف كقائمة متتالية مباشرة: الأدوات المفعّلة + الإدارة + KPI + المراجع المخصصة */
export function buildGoalSourceOptions(
  enabledTools: ToolDefinition[],
  options?: {
    includeFeasibilityLabel?: string;
    includeCustomOption?: boolean;
    customSources?: string[];
  }
): FilterOption[] {
  const toolOptions: FilterOption[] = [];
  const seen = new Set<string>();

  if (options?.includeFeasibilityLabel) {
    seen.add('feasibility-study');
    toolOptions.push({
      value: 'feasibility-study',
      label: options.includeFeasibilityLabel,
    });
  }

  for (const tool of enabledTools) {
    if (seen.has(tool.slug)) continue;
    seen.add(tool.slug);
    toolOptions.push({
      value: tool.slug,
      label: tool.name,
    });
  }

  const otherOptions: FilterOption[] = [
    {
      value: 'management',
      label: 'الإدارة',
    },
    {
      value: 'kpi',
      label: 'KPI',
    },
  ];

  if (options?.includeCustomOption !== false) {
    otherOptions.push({
      value: 'custom',
      label: 'أخرى / مخصص',
    });
  }

  const customList = deduplicateCustomSources(options?.customSources ?? []);
  const customOptions: FilterOption[] = customList.map((label) => ({
    value: `custom:${label}`,
    label,
  }));

  return [...toolOptions, ...otherOptions, ...customOptions];
}

/** خطاف موحّد لإرجاع خيارات وإعدادات فلتر "مرجع الهدف" (SourceFilter) */
export function useSourceFilterConfig(options?: {
  key?: string;
  includeFeasibilityLabel?: string;
  includeCustomOption?: boolean;
}): {
  options: FilterOption[];
  customSources: string[];
  filterConfig: FilterItemConfig;
} {
  const { isAuthenticated } = useAuth();
  const { filterEnabledTools } = useEnabledTools();
  const { data: savedCustomSources = [] } = useCustomGoalSources(isAuthenticated);

  const customSources = useMemo(
    () => deduplicateCustomSources(savedCustomSources),
    [savedCustomSources]
  );

  const availableTools = useMemo(
    () => filterEnabledTools(getAvailableTools()),
    [filterEnabledTools]
  );

  const sourceOptions = useMemo(
    () =>
      buildGoalSourceOptions(availableTools, {
        includeFeasibilityLabel: options?.includeFeasibilityLabel,
        includeCustomOption: options?.includeCustomOption,
        customSources,
      }),
    [availableTools, options?.includeFeasibilityLabel, options?.includeCustomOption, customSources]
  );

  const filterConfig: FilterItemConfig = useMemo(
    () => ({
      key: options?.key || 'source',
      label: SOURCE_FILTER_LABEL,
      placeholder: SOURCE_FILTER_LABEL,
      type: 'select',
      icon: BarChart3,
      isAllOptionLabel: SOURCE_FILTER_ALL_LABEL,
      options: sourceOptions,
      searchThreshold: 12,
    }),
    [options?.key, sourceOptions]
  );

  return { options: sourceOptions, customSources, filterConfig };
}

export interface SourceFilterProps
  extends Omit<FilterSelectProps, 'label' | 'options' | 'isAllOptionLabel' | 'icon'> {
  label?: string;
  isAllOptionLabel?: string;
  includeFeasibilityLabel?: string;
}

/**
 * مكوّن فلتر "مرجع الهدف" الموحّد (SourceFilter) — يُستخدم في كل الصفحات والجداول
 */
export const SourceFilter: React.FC<SourceFilterProps> = ({
  label = SOURCE_FILTER_LABEL,
  isAllOptionLabel = SOURCE_FILTER_ALL_LABEL,
  placeholder = SOURCE_FILTER_LABEL,
  includeFeasibilityLabel,
  searchThreshold = 12,
  ...rest
}) => {
  const { options } = useSourceFilterConfig({ includeFeasibilityLabel });

  return (
    <FilterSelect
      label={label}
      placeholder={placeholder}
      isAllOptionLabel={isAllOptionLabel}
      icon={BarChart3}
      options={options}
      searchThreshold={searchThreshold}
      {...rest}
    />
  );
};

export default SourceFilter;
