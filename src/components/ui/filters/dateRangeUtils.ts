export interface DateRange {
  start: Date;
  end: Date;
}

export type PresetGroupId = 'current' | 'past' | 'future';

export interface DateRangePreset {
  id: string;
  label: string;
  group: PresetGroupId;
  getRange: (now?: Date) => DateRange;
}

export interface DateRangePresetGroup {
  id: PresetGroupId;
  label: string;
  presets: DateRangePreset[];
}

export interface CalendarDayCell {
  date: Date;
  isCurrentMonth: boolean;
}

export interface ManualSelectionState {
  start: Date | null;
  end: Date | null;
  awaitingEnd: boolean;
}

export const MONTH_LONG_AR = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

export const MONTH_SHORT_AR = MONTH_LONG_AR;

// بداية الأسبوع المعتمدة في التطبيق: السبت (0 = السبت ... 6 = الجمعة في شبكة التقويم العربية)
export const WEEKDAY_LABELS_AR = [
  'سبت',
  'أحد',
  'إثنين',
  'ثلاثاء',
  'أربعاء',
  'خميس',
  'جمعة',
] as const;

export const PRESET_GROUP_LABELS: Record<PresetGroupId, string> = {
  current: 'الحالي',
  past: 'السابق',
  future: 'القادم',
};

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function endOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function compareDays(a: Date, b: Date): number {
  const ta = startOfDay(a).getTime();
  const tb = startOfDay(b).getTime();
  if (ta < tb) return -1;
  if (ta > tb) return 1;
  return 0;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function isDateDisabled(date: Date, minDate?: Date, maxDate?: Date): boolean {
  const day = startOfDay(date).getTime();
  if (minDate && day < startOfDay(minDate).getTime()) return true;
  if (maxDate && day > startOfDay(maxDate).getTime()) return true;
  return false;
}

/** صيغة DD/MM/YYYY بالأرقام اللاتينية (0-9) */
export function formatInputDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${dd}/${mm}/${yyyy}`;
}

/** تحليل صيغة DD/MM/YYYY بالتوقيت المحلي؛ يرجع null لأي تاريخ غير صالح */
export function parseInputDate(value: string): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const candidate = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate;
}

export function formatIsoDate(date: Date): string {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseIsoDate(value: string): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const candidate = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate;
}

/** أول يوم في الشهر 00:00:00.000 إلى آخر يوم 23:59:59.999 */
export function getMonthRange(year: number, month: number): DateRange {
  const start = new Date(year, month, 1, 0, 0, 0, 0);
  const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

/** أول يوم في الأسبوع (السبت) وآخر يوم (الجمعة) */
export function getSaturdayWeekRange(anchor: Date, weekOffset = 0): DateRange {
  const day = anchor.getDay(); // 0=Sun..6=Sat
  const diffToSaturday = (day + 1) % 7;
  const saturday = addDays(anchor, -diffToSaturday + weekOffset * 7);
  const friday = addDays(saturday, 6);
  return { start: startOfDay(saturday), end: endOfDay(friday) };
}

export function isMonthDisabled(
  year: number,
  month: number,
  minDate?: Date,
  maxDate?: Date
): boolean {
  const { start, end } = getMonthRange(year, month);
  if (minDate && end.getTime() < startOfDay(minDate).getTime()) return true;
  if (maxDate && start.getTime() > endOfDay(maxDate).getTime()) return true;
  return false;
}

export type MonthHighlight = 'full' | 'partial' | 'none';

export function getMonthHighlightState(
  year: number,
  month: number,
  range: { start: Date | null; end: Date | null }
): MonthHighlight {
  if (!range.start) return 'none';
  const rangeStart = startOfDay(range.start);
  const rangeEnd = endOfDay(range.end ?? range.start);
  const { start: mStart, end: mEnd } = getMonthRange(year, month);

  if (isSameDay(rangeStart, mStart) && isSameDay(rangeEnd, mEnd)) {
    return 'full';
  }
  if (rangeStart.getTime() <= mEnd.getTime() && rangeEnd.getTime() >= mStart.getTime()) {
    return 'partial';
  }
  return 'none';
}

/** شبكة 42 يومًا (6 أسابيع × 7 أيام) تبدأ بالسبت */
export function getCalendarDays(year: number, month: number): CalendarDayCell[] {
  const firstOfMonth = new Date(year, month, 1);
  const startOffset = (firstOfMonth.getDay() + 1) % 7; // 0 = السبت
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const date = addDays(gridStart, i);
    cells.push({
      date,
      isCurrentMonth: date.getMonth() === month && date.getFullYear() === year,
    });
  }
  return cells;
}

export function applyManualDayClick(
  current: ManualSelectionState,
  clickedDate: Date
): ManualSelectionState {
  const clicked = startOfDay(clickedDate);
  if (!current.awaitingEnd || !current.start) {
    return {
      start: clicked,
      end: endOfDay(clicked),
      awaitingEnd: true,
    };
  }

  const first = startOfDay(current.start);
  if (compareDays(clicked, first) < 0) {
    return {
      start: clicked,
      end: endOfDay(first),
      awaitingEnd: false,
    };
  }

  return {
    start: first,
    end: endOfDay(clicked),
    awaitingEnd: false,
  };
}

export const DEFAULT_DATE_RANGE_PRESETS: DateRangePreset[] = [
  // الحالي
  {
    id: 'today',
    label: 'اليوم',
    group: 'current',
    getRange: (now = new Date()) => ({
      start: startOfDay(now),
      end: endOfDay(now),
    }),
  },
  {
    id: 'this_week',
    label: 'هذا الأسبوع',
    group: 'current',
    getRange: (now = new Date()) => getSaturdayWeekRange(now, 0),
  },
  {
    id: 'this_month',
    label: 'هذا الشهر',
    group: 'current',
    getRange: (now = new Date()) => getMonthRange(now.getFullYear(), now.getMonth()),
  },
  // السابق
  {
    id: 'yesterday',
    label: 'أمس',
    group: 'past',
    getRange: (now = new Date()) => {
      const y = addDays(now, -1);
      return { start: startOfDay(y), end: endOfDay(y) };
    },
  },
  {
    id: 'last_week',
    label: 'الأسبوع الماضي',
    group: 'past',
    getRange: (now = new Date()) => getSaturdayWeekRange(now, -1),
  },
  {
    id: 'last_month',
    label: 'الشهر الماضي',
    group: 'past',
    getRange: (now = new Date()) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return getMonthRange(d.getFullYear(), d.getMonth());
    },
  },
  {
    id: 'last_7_days',
    label: 'آخر 7 أيام',
    group: 'past',
    getRange: (now = new Date()) => ({
      start: startOfDay(addDays(now, -6)),
      end: endOfDay(now),
    }),
  },
  {
    id: 'last_30_days',
    label: 'آخر 30 يومًا',
    group: 'past',
    getRange: (now = new Date()) => ({
      start: startOfDay(addDays(now, -29)),
      end: endOfDay(now),
    }),
  },
  // القادم
  {
    id: 'tomorrow',
    label: 'غدًا',
    group: 'future',
    getRange: (now = new Date()) => {
      const t = addDays(now, 1);
      return { start: startOfDay(t), end: endOfDay(t) };
    },
  },
  {
    id: 'next_week',
    label: 'الأسبوع القادم',
    group: 'future',
    getRange: (now = new Date()) => getSaturdayWeekRange(now, 1),
  },
  {
    id: 'next_month',
    label: 'الشهر القادم',
    group: 'future',
    getRange: (now = new Date()) => {
      const d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      return getMonthRange(d.getFullYear(), d.getMonth());
    },
  },
  {
    id: 'next_7_days',
    label: 'الـ 7 أيام القادمة',
    group: 'future',
    getRange: (now = new Date()) => ({
      start: startOfDay(now),
      end: endOfDay(addDays(now, 7)),
    }),
  },
  {
    id: 'next_30_days',
    label: 'الـ 30 يومًا القادمة',
    group: 'future',
    getRange: (now = new Date()) => ({
      start: startOfDay(now),
      end: endOfDay(addDays(now, 30)),
    }),
  },
];

/** دالة مساعدة مشتركة لحساب كل النطاقات السريعة دفعة واحدة */
export function getPresetRanges(now: Date = new Date()): Record<string, DateRange> {
  const result: Record<string, DateRange> = {};
  for (const preset of DEFAULT_DATE_RANGE_PRESETS) {
    result[preset.id] = preset.getRange(now);
  }
  return result;
}

export function groupPresets(presets: DateRangePreset[] = DEFAULT_DATE_RANGE_PRESETS): DateRangePresetGroup[] {
  const order: PresetGroupId[] = ['current', 'past', 'future'];
  return order
    .map((groupId) => ({
      id: groupId,
      label: PRESET_GROUP_LABELS[groupId],
      presets: presets.filter((p) => p.group === groupId),
    }))
    .filter((g) => g.presets.length > 0);
}

export function findMatchingPreset(
  start: Date,
  end: Date,
  presets: DateRangePreset[] = DEFAULT_DATE_RANGE_PRESETS,
  now: Date = new Date()
): DateRangePreset | null {
  for (const preset of presets) {
    const r = preset.getRange(now);
    if (isSameDay(start, r.start) && isSameDay(end, r.end)) {
      return preset;
    }
  }
  return null;
}

export function formatDisplayDate(date: Date): string {
  return formatInputDate(date);
}

export function formatDisplayRange(
  start: Date,
  end: Date,
  presets: DateRangePreset[] = DEFAULT_DATE_RANGE_PRESETS,
  now: Date = new Date()
): string {
  const matched = findMatchingPreset(start, end, presets, now);
  if (matched) return matched.label;
  return `${formatInputDate(start)} - ${formatInputDate(end)}`;
}

export function formatRangeLabelFromIso(
  from?: string,
  to?: string,
  now: Date = new Date()
): string {
  const start = from ? parseIsoDate(from) : null;
  const end = to ? parseIsoDate(to) : null;
  if (start && end) return formatDisplayRange(start, end, DEFAULT_DATE_RANGE_PRESETS, now);
  if (start) return `من ${formatInputDate(start)}`;
  if (end) return `حتى ${formatInputDate(end)}`;
  return '';
}

export function getDefaultLast7DaysRange(now = new Date()): DateRange {
  return getPresetRanges(now).last_7_days;
}
