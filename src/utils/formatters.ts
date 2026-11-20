/**
 * أدوات تنسيق موحدة للأرقام والعملات والتواريخ بالأرقام اللاتينية (0-9)
 * حتى عند استخدام الواجهة العربية (RTL).
 */

export const LATIN_ARABIC_LOCALE = 'ar-u-nu-latn';

export const CURRENCY_SYMBOLS: Record<string, string> = {
  SAR: 'ر.س',
  AED: 'د.إ',
  USD: '$',
  EUR: '€',
  GBP: '£',
  KWD: 'د.ك',
  QAR: 'ر.ق',
  BHD: 'د.ب',
  OMR: 'ر.ع',
  EGP: 'ج.م',
};

export function getCurrencySymbol(currency: string): string {
  return CURRENCY_SYMBOLS[currency] || currency;
}

/**
 * تنسيق الأرقام باستخدام الأرقام اللاتينية (0-9).
 */
export function formatNumber(
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions
): string {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(LATIN_ARABIC_LOCALE, options).format(num);
}

/**
 * تنسيق المبالغ المالية مع رمز العملة بالأرقام اللاتينية.
 */
export function formatCurrency(
  amount: number | null | undefined,
  currency = 'SAR',
  options?: Intl.NumberFormatOptions
): string {
  return `${formatNumber(amount, options)} ${getCurrencySymbol(currency)}`;
}

/**
 * تنسيق المبالغ المالية باستخدام Intl.NumberFormat (style: 'currency') بالأرقام اللاتينية.
 */
export function formatIntlCurrency(
  amount: number | null | undefined,
  currency = 'SAR',
  options?: Intl.NumberFormatOptions
): string {
  const num = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(LATIN_ARABIC_LOCALE, {
    style: 'currency',
    currency,
    ...options,
  }).format(num);
}

/**
 * تنسيق النسب المئوية بالأرقام اللاتينية.
 */
export function formatPercent(
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions
): string {
  return `${formatNumber(value, options)}%`;
}

function toValidDate(date: Date | string | number): Date | null {
  const d = date instanceof Date ? date : new Date(date);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * تنسيق التاريخ بالأرقام اللاتينية.
 */
export function formatDate(
  date: Date | string | number,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = toValidDate(date);
  if (!d) return '';
  return new Intl.DateTimeFormat(LATIN_ARABIC_LOCALE, options).format(d);
}

/**
 * تنسيق التاريخ والوقت بالأرقام اللاتينية.
 */
export function formatDateTime(
  date: Date | string | number,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = toValidDate(date);
  if (!d) return '';
  return new Intl.DateTimeFormat(
    LATIN_ARABIC_LOCALE,
    options ?? {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }
  ).format(d);
}

/**
 * تنسيق الوقت بالأرقام اللاتينية.
 */
export function formatTime(
  date: Date | string | number,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = toValidDate(date);
  if (!d) return '';
  return new Intl.DateTimeFormat(
    LATIN_ARABIC_LOCALE,
    options ?? {
      hour: '2-digit',
      minute: '2-digit',
    }
  ).format(d);
}
