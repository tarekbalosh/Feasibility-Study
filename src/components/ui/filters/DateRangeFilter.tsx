import React, { useMemo } from 'react';
import { DateRangeValue } from './types';
import { DateRangePicker } from './DateRangePicker';
import { DateRange, formatIsoDate, parseIsoDate } from './dateRangeUtils';

export interface DateRangeFilterProps {
  label?: string;
  value?: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  className?: string;
  disabled?: boolean;
  id?: string;
  minDate?: Date;
  maxDate?: Date;
  compact?: boolean;
}

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  label = 'نطاق التاريخ',
  value = {},
  onChange,
  className = '',
  disabled = false,
  id,
  minDate,
  maxDate,
  compact = false,
}) => {
  const pickerValue = useMemo(() => {
    const start = value?.from ? parseIsoDate(value.from) : null;
    const end = value?.to ? parseIsoDate(value.to) : null;
    if (!start && !end) return null;
    return {
      start: start ?? end,
      end: end ?? start,
    };
  }, [value?.from, value?.to]);

  const handleChange = (range: DateRange | null) => {
    if (!range) {
      onChange({});
      return;
    }
    onChange({
      from: formatIsoDate(range.start),
      to: formatIsoDate(range.end),
    });
  };

  return (
    <DateRangePicker
      id={id}
      value={pickerValue}
      onChange={handleChange}
      placeholder={label}
      className={className}
      disabled={disabled}
      minDate={minDate}
      maxDate={maxDate}
      compact={compact}
    />
  );
};

export default DateRangeFilter;
