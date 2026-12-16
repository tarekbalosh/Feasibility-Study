import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';
import {
  DateRange,
  DateRangePreset,
  ManualSelectionState,
  DEFAULT_DATE_RANGE_PRESETS,
  MONTH_LONG_AR,
  MONTH_SHORT_AR,
  WEEKDAY_LABELS_AR,
  startOfDay,
  endOfDay,
  isSameDay,
  compareDays,
  addDays,
  isDateDisabled,
  formatDisplayRange,
  formatInputDate,
  parseInputDate,
  getMonthRange,
  isMonthDisabled,
  getMonthHighlightState,
  getCalendarDays,
  applyManualDayClick,
  groupPresets,
} from './dateRangeUtils';

export interface DateRangePickerProps {
  value?: { start?: Date | null; end?: Date | null } | null;
  onChange: (range: DateRange | null) => void;
  presets?: DateRangePreset[];
  minDate?: Date;
  maxDate?: Date;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  compact?: boolean;
}

export const DateRangePicker: React.FC<DateRangePickerProps> = ({
  value,
  onChange,
  presets = DEFAULT_DATE_RANGE_PRESETS,
  minDate,
  maxDate,
  placeholder = 'نطاق التاريخ',
  className = '',
  disabled = false,
  id,
  compact = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [monthsExpandedMobile, setMonthsExpandedMobile] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);

  const initialAnchor = useMemo(() => {
    if (value?.start) return value.start;
    return new Date();
  }, [value?.start]);

  const [viewYear, setViewYear] = useState(initialAnchor.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialAnchor.getMonth());

  const [draft, setDraft] = useState<ManualSelectionState>({
    start: value?.start ? startOfDay(value.start) : null,
    end: value?.end ? endOfDay(value.end) : value?.start ? endOfDay(value.start) : null,
    awaitingEnd: false,
  });
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const [startInput, setStartInput] = useState(value?.start ? formatInputDate(value.start) : '');
  const [endInput, setEndInput] = useState(
    value?.end ? formatInputDate(value.end) : value?.start ? formatInputDate(value.start) : ''
  );
  const [inputError, setInputError] = useState<string | null>(null);
  const [focusedDay, setFocusedDay] = useState<Date | null>(null);
  const [focusedMonth, setFocusedMonth] = useState<number>(initialAnchor.getMonth());

  const dayButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const monthButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const syncFromProp = () => {
    const s = value?.start ? startOfDay(value.start) : null;
    const e = value?.end ? endOfDay(value.end) : s ? endOfDay(s) : null;
    setDraft({ start: s, end: e, awaitingEnd: false });
    setHoverDate(null);
    setStartInput(s ? formatInputDate(s) : '');
    setEndInput(e ? formatInputDate(e) : '');
    setInputError(null);
    const anchor = s ?? new Date();
    setViewYear(anchor.getFullYear());
    setViewMonth(anchor.getMonth());
    setFocusedDay(s ?? anchor);
    setFocusedMonth(anchor.getMonth());
  };

  useEffect(() => {
    if (!isOpen) {
      syncFromProp();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.start, value?.end, isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const triggerEl = containerRef.current;
      const popEl = popoverRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      const popW = popEl?.offsetWidth || Math.min(500, window.innerWidth - 24);
      const popH = popEl?.offsetHeight || 430;
      const margin = 12;

      // في RTL نفضّل محاذاة الحافة اليمنى للنافذة مع الحافة اليمنى للزر، مع ضمان بقائها داخل حدود الشاشة
      let left = rect.right - popW;
      if (left < margin) left = margin;
      if (left + popW > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - popW - margin);
      }

      let top = rect.bottom + 6;
      if (top + popH > window.innerHeight - margin && rect.top - popH - 6 >= margin) {
        top = rect.top - popH - 6;
      }

      setPopoverPos({ top, left });
    };

    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const now = useMemo(() => new Date(), []);
  const calendarDays = useMemo(() => getCalendarDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const presetGroups = useMemo(() => groupPresets(presets), [presets]);

  const previewRange = useMemo(() => {
    if (!draft.start) return { start: null as Date | null, end: null as Date | null };
    if (draft.awaitingEnd && hoverDate) {
      if (compareDays(hoverDate, draft.start) < 0) {
        return { start: startOfDay(hoverDate), end: endOfDay(draft.start) };
      }
      return { start: startOfDay(draft.start), end: endOfDay(hoverDate) };
    }
    return { start: draft.start, end: draft.end ?? endOfDay(draft.start) };
  }, [draft, hoverDate]);

  const navigateMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setFocusedMonth(next.getMonth());
  };

  const navigateYear = (delta: number) => {
    setViewYear((y) => y + delta);
  };

  const applyRangeToDraft = (range: DateRange, jumpToMonth = true) => {
    const s = startOfDay(range.start);
    const e = endOfDay(range.end);
    setDraft({ start: s, end: e, awaitingEnd: false });
    setHoverDate(null);
    setStartInput(formatInputDate(s));
    setEndInput(formatInputDate(e));
    setInputError(null);
    if (jumpToMonth) {
      setViewYear(s.getFullYear());
      setViewMonth(s.getMonth());
      setFocusedDay(s);
      setFocusedMonth(s.getMonth());
    }
  };

  const handleDayClick = (date: Date) => {
    if (isDateDisabled(date, minDate, maxDate)) return;
    const next = applyManualDayClick(draft, date);
    setDraft(next);
    setHoverDate(null);
    if (next.start) setStartInput(formatInputDate(next.start));
    if (next.end) setEndInput(formatInputDate(next.end));
    setInputError(null);
    setFocusedDay(date);
    if (date.getMonth() !== viewMonth || date.getFullYear() !== viewYear) {
      setViewYear(date.getFullYear());
      setViewMonth(date.getMonth());
    }
  };

  const handleMonthClick = (monthIdx: number) => {
    if (isMonthDisabled(viewYear, monthIdx, minDate, maxDate)) return;
    const range = getMonthRange(viewYear, monthIdx);
    const clampedStart =
      minDate && compareDays(range.start, minDate) < 0 ? startOfDay(minDate) : range.start;
    const clampedEnd =
      maxDate && compareDays(range.end, maxDate) > 0 ? endOfDay(maxDate) : range.end;
    applyRangeToDraft({ start: clampedStart, end: clampedEnd }, true);
  };

  const handlePresetClick = (preset: DateRangePreset) => {
    const range = preset.getRange(new Date());
    applyRangeToDraft(range, true);
  };

  const validateAndSyncInputs = (nextStartStr: string, nextEndStr: string) => {
    if (!nextStartStr.trim() && !nextEndStr.trim()) {
      setDraft({ start: null, end: null, awaitingEnd: false });
      setInputError(null);
      return;
    }

    const parsedStart = parseInputDate(nextStartStr);
    const parsedEnd = parseInputDate(nextEndStr);

    if (!parsedStart || !parsedEnd) {
      setInputError('استخدم صيغة DD/MM/YYYY');
      return;
    }
    if (isDateDisabled(parsedStart, minDate, maxDate) || isDateDisabled(parsedEnd, minDate, maxDate)) {
      setInputError('التاريخ خارج النطاق المسموح');
      return;
    }
    if (compareDays(parsedStart, parsedEnd) > 0) {
      setInputError('تاريخ البداية يجب أن يكون قبل أو مساويًا لتاريخ النهاية');
      return;
    }

    setInputError(null);
    setDraft({ start: startOfDay(parsedStart), end: endOfDay(parsedEnd), awaitingEnd: false });
    setViewYear(parsedStart.getFullYear());
    setViewMonth(parsedStart.getMonth());
  };

  const handleStartInputChange = (val: string) => {
    setStartInput(val);
    validateAndSyncInputs(val, endInput);
  };

  const handleEndInputChange = (val: string) => {
    setEndInput(val);
    validateAndSyncInputs(startInput, val);
  };

  // التنقل بلوحة المفاتيح متوافق مع اتجاه RTL
  const handleDayKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, date: Date) => {
    let delta = 0;
    if (e.key === 'ArrowLeft') delta = 1;
    else if (e.key === 'ArrowRight') delta = -1;
    else if (e.key === 'ArrowDown') delta = 7;
    else if (e.key === 'ArrowUp') delta = -7;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleDayClick(date);
      return;
    } else {
      return;
    }

    e.preventDefault();
    const target = addDays(date, delta);
    setFocusedDay(target);
    if (target.getMonth() !== viewMonth || target.getFullYear() !== viewYear) {
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
    }
    const key = `${target.getFullYear()}-${target.getMonth()}-${target.getDate()}`;
    requestAnimationFrame(() => {
      dayButtonRefs.current[key]?.focus();
    });
  };

  const handleMonthKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, monthIdx: number) => {
    let nextMonth = monthIdx;
    if (e.key === 'ArrowLeft') nextMonth = (monthIdx + 1) % 12;
    else if (e.key === 'ArrowRight') nextMonth = (monthIdx + 11) % 12;
    else if (e.key === 'ArrowDown') nextMonth = (monthIdx + 4) % 12;
    else if (e.key === 'ArrowUp') nextMonth = (monthIdx + 8) % 12;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleMonthClick(monthIdx);
      return;
    } else {
      return;
    }

    e.preventDefault();
    setFocusedMonth(nextMonth);
    requestAnimationFrame(() => {
      monthButtonRefs.current[nextMonth]?.focus();
    });
  };

  const isDoneDisabled = Boolean(inputError) || !draft.start;

  const handleDone = () => {
    if (isDoneDisabled || !draft.start) return;
    const finalStart = startOfDay(draft.start);
    const finalEnd = endOfDay(draft.end ?? draft.start);
    onChange({ start: finalStart, end: finalEnd });
    setIsOpen(false);
  };

  const handleCancel = () => {
    syncFromProp();
    setIsOpen(false);
  };

  const activeLabel = useMemo(() => {
    if (value?.start && value?.end) {
      return formatDisplayRange(value.start, value.end, presets, now);
    }
    if (value?.start) {
      return formatDisplayRange(value.start, value.start, presets, now);
    }
    return placeholder;
  }, [value?.start, value?.end, placeholder, presets, now]);

  const hasValue = Boolean(value?.start);

  const isPresetActive = (preset: DateRangePreset) => {
    if (!draft.start || !draft.end) return false;
    const r = preset.getRange(now);
    return isSameDay(draft.start, r.start) && isSameDay(draft.end, r.end);
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`} dir="rtl">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!isOpen) syncFromProp();
          setIsOpen((o) => !o);
        }}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={hasValue ? `نطاق التاريخ: ${activeLabel}` : placeholder}
        className={`${compact ? 'h-9 w-auto max-w-[160px] px-2.5 text-xs gap-1.5' : 'h-10 w-[164px] px-3 text-xs sm:text-sm gap-2'} rounded-xl border font-medium transition-[color,background-color,border-color] duration-150 flex items-center justify-between outline-none select-none whitespace-nowrap ${disabled
            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
            : hasValue
              ? compact
                ? 'bg-indigo-50/70 border-indigo-300 text-indigo-700 shadow-xs'
                : 'bg-emerald-50/70 border-emerald-300 text-emerald-800 shadow-xs'
              : compact
                ? 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/50 shadow-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/50 shadow-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500'
          }`}
      >
        <span className={`flex items-center truncate ${compact ? 'gap-1.5' : 'gap-2'}`}>
          <CalendarIcon
            size={compact ? 13 : 15}
            className={`shrink-0 ${hasValue ? (compact ? 'text-indigo-600' : 'text-emerald-600') : 'text-slate-400'}`}
          />
          <span className="truncate">{activeLabel}</span>
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-slate-400 transition-transform duration-150 ${isOpen ? (compact ? 'rotate-180 text-indigo-600' : 'rotate-180 text-emerald-600') : ''
            }`}
        />
      </button>

      {isOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-modal="false"
          aria-label="منتقي نطاق التاريخ"
          dir="rtl"
          style={
            popoverPos
              ? { position: 'fixed', top: `${popoverPos.top}px`, left: `${popoverPos.left}px` }
              : { position: 'fixed', top: '-9999px', left: '-9999px' }
          }
          className="z-[100] w-[calc(100vw-24px)] sm:w-[500px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-24px)] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl text-right"
        >
          <div className="flex flex-col sm:flex-row">
            {/* العمود الأيمن في RTL: الاختيارات السريعة مقسمة إلى الحالي / السابق / القادم */}
            <div className="w-full sm:w-40 p-2 bg-slate-50/70 border-b sm:border-b-0 sm:border-l border-slate-100 max-h-[180px] sm:max-h-none overflow-y-auto space-y-1.5">
              {presetGroups.map((group, gIdx) => (
                <div
                  key={group.id}
                  className={gIdx > 0 ? 'pt-1.5 border-t border-slate-200/80' : ''}
                >
                  <p className="px-2 pb-0.5 text-[10px] font-bold text-slate-400">
                    {group.label}
                  </p>
                  <div className="flex flex-row sm:flex-col flex-wrap gap-0.5">
                    {group.presets.map((preset) => {
                      const active = isPresetActive(preset);
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handlePresetClick(preset)}
                          className={`text-right px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${active
                              ? 'bg-emerald-100 text-emerald-800 font-semibold'
                              : 'text-slate-700 hover:bg-slate-200/60'
                            }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* العمود الأيسر في RTL: التقويم + حقلا البداية والنهاية + شبكة الأشهر */}
            <div className="flex-1 p-3 space-y-2.5">
              {/* رأس التقويم */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => navigateMonth(-1)}
                  aria-label="الشهر السابق"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <ChevronRight size={15} />
                </button>
                <span className="text-xs font-semibold text-slate-800">
                  {MONTH_LONG_AR[viewMonth]} {viewYear}
                </span>
                <button
                  type="button"
                  onClick={() => navigateMonth(1)}
                  aria-label="الشهر التالي"
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                >
                  <ChevronLeft size={15} />
                </button>
              </div>

              {/* شبكة الأيام */}
              <div
                role="grid"
                aria-label={`${MONTH_LONG_AR[viewMonth]} ${viewYear}`}
                className="select-none"
              >
                <div role="row" className="grid grid-cols-7 mb-0.5">
                  {WEEKDAY_LABELS_AR.map((wd) => (
                    <div
                      key={wd}
                      role="columnheader"
                      className="text-center text-[10px] font-medium text-slate-400 py-0.5"
                    >
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-y-0.5">
                  {calendarDays.map(({ date, isCurrentMonth }) => {
                    const dayDisabled = isDateDisabled(date, minDate, maxDate);
                    const isStart = previewRange.start ? isSameDay(date, previewRange.start) : false;
                    const isEnd = previewRange.end ? isSameDay(date, previewRange.end) : false;
                    const isSelectedEdge = isStart || isEnd;
                    const inBetween =
                      previewRange.start &&
                      previewRange.end &&
                      compareDays(date, previewRange.start) > 0 &&
                      compareDays(date, previewRange.end) < 0;
                    const isSingleDayRange =
                      previewRange.start &&
                      previewRange.end &&
                      isSameDay(previewRange.start, previewRange.end);
                    const isToday = isSameDay(date, now);

                    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
                    const isFocusable = focusedDay
                      ? isSameDay(date, focusedDay)
                      : isCurrentMonth && date.getDate() === 1;

                    return (
                      <div
                        key={key}
                        role="gridcell"
                        aria-selected={isSelectedEdge || Boolean(inBetween)}
                        className={`relative h-7 flex items-center justify-center ${inBetween
                            ? 'bg-emerald-100'
                            : isStart && !isSingleDayRange && previewRange.end
                              ? 'bg-gradient-to-l from-transparent via-emerald-100/80 to-emerald-100 rounded-r-full'
                              : isEnd && !isSingleDayRange && previewRange.start
                                ? 'bg-gradient-to-r from-transparent via-emerald-100/80 to-emerald-100 rounded-l-full'
                                : ''
                          }`}
                      >
                        <button
                          ref={(el) => {
                            dayButtonRefs.current[key] = el;
                          }}
                          type="button"
                          disabled={dayDisabled}
                          tabIndex={isFocusable ? 0 : -1}
                          aria-label={`${date.getDate()} ${MONTH_LONG_AR[date.getMonth()]} ${date.getFullYear()}`}
                          onClick={() => handleDayClick(date)}
                          onMouseEnter={() => {
                            if (draft.awaitingEnd) setHoverDate(date);
                          }}
                          onKeyDown={(e) => handleDayKeyDown(e, date)}
                          className={`w-7 h-7 rounded-full text-[11px] font-medium flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/50 ${dayDisabled
                              ? 'text-slate-300 cursor-not-allowed'
                              : isSelectedEdge
                                ? 'bg-emerald-600 text-white font-semibold shadow-xs'
                                : inBetween
                                  ? 'text-emerald-900 hover:bg-emerald-200/70'
                                  : isCurrentMonth
                                    ? 'text-slate-700 hover:bg-slate-100'
                                    : 'text-slate-300 hover:bg-slate-50'
                            } ${isToday && !isSelectedEdge ? 'ring-1 ring-emerald-400' : ''}`}
                        >
                          {date.getDate()}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* حقلا تاريخ البداية والنهاية بصيغة DD/MM/YYYY */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label
                    htmlFor={`${id || 'drp'}-start-input`}
                    className="block text-[10px] font-medium text-slate-500 mb-0.5"
                  >
                    تاريخ البداية
                  </label>
                  <input
                    id={`${id || 'drp'}-start-input`}
                    type="text"
                    dir="ltr"
                    aria-label="تاريخ البداية"
                    placeholder="DD/MM/YYYY"
                    value={startInput}
                    onChange={(e) => handleStartInputChange(e.target.value)}
                    className={`w-full h-7 px-2 rounded-md border text-[11px] text-center text-slate-800 bg-white focus:outline-none focus:ring-1 ${inputError
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/30'
                        : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/30'
                      }`}
                  />
                </div>
                <div>
                  <label
                    htmlFor={`${id || 'drp'}-end-input`}
                    className="block text-[10px] font-medium text-slate-500 mb-0.5"
                  >
                    تاريخ النهاية
                  </label>
                  <input
                    id={`${id || 'drp'}-end-input`}
                    type="text"
                    dir="ltr"
                    aria-label="تاريخ النهاية"
                    placeholder="DD/MM/YYYY"
                    value={endInput}
                    onChange={(e) => handleEndInputChange(e.target.value)}
                    className={`w-full h-7 px-2 rounded-md border text-[11px] text-center text-slate-800 bg-white focus:outline-none focus:ring-1 ${inputError
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/30'
                        : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/30'
                      }`}
                  />
                </div>
              </div>
              {inputError && (
                <p role="alert" className="text-[10px] text-rose-600 font-medium">
                  {inputError}
                </p>
              )}

              {/* زر طي/فتح الأشهر على الجوال */}
              <div className="sm:hidden pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMonthsExpandedMobile((v) => !v)}
                  aria-expanded={monthsExpandedMobile}
                  className="w-full flex items-center justify-between py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                >
                  <span>الأشهر</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${monthsExpandedMobile ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>

              {/* شبكة الأشهر (4×3) */}
              <div
                className={`${monthsExpandedMobile ? 'block' : 'hidden sm:block'
                  } pt-1.5 sm:border-t sm:border-slate-100`}
              >
                <div className="flex items-center justify-between px-1 mb-1">
                  <button
                    type="button"
                    onClick={() => navigateYear(-1)}
                    aria-label="السنة السابقة"
                    className="p-0.5 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                  >
                    <ChevronRight size={14} />
                  </button>
                  <span className="text-[11px] font-semibold text-slate-700">{viewYear}</span>
                  <button
                    type="button"
                    onClick={() => navigateYear(1)}
                    aria-label="السنة التالية"
                    className="p-0.5 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                  >
                    <ChevronLeft size={14} />
                  </button>
                </div>

                <div role="grid" aria-label={`أشهر سنة ${viewYear}`} className="grid grid-cols-4 gap-1">
                  {MONTH_SHORT_AR.map((mLabel, mIdx) => {
                    const mDisabled = isMonthDisabled(viewYear, mIdx, minDate, maxDate);
                    const highlight = getMonthHighlightState(viewYear, mIdx, previewRange);
                    const isRealWorldCurrent =
                      now.getFullYear() === viewYear && now.getMonth() === mIdx;

                    return (
                      <button
                        key={mLabel}
                        ref={(el) => {
                          monthButtonRefs.current[mIdx] = el;
                        }}
                        type="button"
                        disabled={mDisabled}
                        tabIndex={focusedMonth === mIdx ? 0 : -1}
                        aria-label={`${MONTH_LONG_AR[mIdx]} ${viewYear}`}
                        aria-pressed={highlight === 'full'}
                        onClick={() => handleMonthClick(mIdx)}
                        onKeyDown={(e) => handleMonthKeyDown(e, mIdx)}
                        className={`h-6 rounded-md text-[11px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${mDisabled
                            ? 'text-slate-300 cursor-not-allowed'
                            : highlight === 'full'
                              ? 'bg-emerald-600 text-white font-semibold'
                              : highlight === 'partial'
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200/70'
                                : 'text-slate-600 hover:bg-slate-100'
                          } ${isRealWorldCurrent && highlight !== 'full'
                            ? 'ring-1 ring-emerald-400'
                            : ''
                          }`}
                      >
                        {mLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* تذييل: إلغاء / تم */}
          <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-slate-100 bg-white">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isDoneDisabled}
              onClick={handleDone}
              className="px-4 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white transition-colors"
            >
              تم
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DateRangePicker;
