import React, { useState } from 'react';
import { Wallet, Calendar } from 'lucide-react';
import { DonutChart, type DonutSlice } from './DonutChart';
import { formatNumber, getCurrencySymbol } from '@/utils/formatters';

export interface MonthBudgetDetail {
  monthIndex: number;
  monthName: string;
  amount: number;
  percentage: number;
}

export interface CurrencyBudgetDetail {
  currency: string;
  total: number;
  tasksCount: number;
  monthly: MonthBudgetDetail[];
}

export interface BudgetYearData {
  currencies: string[];
  defaultCurrency: string;
  hasData: boolean;
  byCurrency: CurrencyBudgetDetail[];
}

interface YearBudgetDonutCardProps {
  data?: BudgetYearData;
  activeCurrency?: string;
  onCurrencyChange?: (currency: string) => void;
}

const SYMBOLS: Record<string, string> = {
  SAR: 'ر.س',
  AED: 'د.إ',
  USD: '$',
  EUR: '€',
  KWD: 'د.ك',
  QAR: 'ر.ق',
  BHD: 'د.ب',
  OMR: 'ر.ع',
  EGP: 'ج.م',
};

// باليت ألوان متناسقة للأشهر النشطة (بنفسجي/أرجواني/نيلي)
const MONTH_COLORS = [
  '#1A4BE6', '#7c3aed', '#8b5cf6', '#a855f7',
  '#c084fc', '#1A4BE6', '#143BB8', '#3730a3',
  '#6d28d9', '#5b21b6', '#9333ea', '#7e22ce'
];

const fmt = (n: number) => formatNumber(Math.round(n));

export function YearBudgetDonutCard({
  data,
  activeCurrency: externalCurrency,
  onCurrencyChange,
}: YearBudgetDonutCardProps) {
  const currencies = data?.currencies || ['SAR'];
  const [internalCurrency, setInternalCurrency] = useState(data?.defaultCurrency || currencies[0] || 'SAR');

  const selectedCurrency = externalCurrency || internalCurrency;
  const currentBudgetData = data?.byCurrency?.find((c) => c.currency === selectedCurrency) || data?.byCurrency?.[0];

  const total = currentBudgetData?.total || 0;
  const hasData = total > 0;
  const currencySymbol = getCurrencySymbol(selectedCurrency);

  const handleCurrencySelect = (cur: string) => {
    setInternalCurrency(cur);
    if (onCurrencyChange) onCurrencyChange(cur);
  };

  const donutSlices: DonutSlice[] = (currentBudgetData?.monthly || []).map((m, idx) => {
    const isEmpty = m.amount <= 0;
    return {
      key: `month-${m.monthIndex}`,
      label: m.monthName,
      value: m.amount,
      displayValue: `${fmt(m.amount)} ${currencySymbol}`,
      percentage: m.percentage,
      color: isEmpty ? '#F1F3F6' : MONTH_COLORS[idx % MONTH_COLORS.length],
      isMuted: isEmpty,
    };
  });

  // تحديد أعلى 3 أشهر إنفاقاً
  const topMonths = (currentBudgetData?.monthly || [])
    .filter((m) => m.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  return (
    <div className="relative flex flex-col justify-between bg-white rounded-3xl border border-gray-100 p-4 sm:p-6 shadow-sm hover:shadow-md transition-shadow">
      {/* Card Header */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5 sm:mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 border border-violet-100">
              <Wallet size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-gray-900 text-base truncate">الميزانية الشهرية للسنة</h3>
              <p className="text-xs text-gray-500">توزيع التكلفة على أشهر السنة (12 شهراً)</p>
            </div>
          </div>

          {/* تبديل العملة */}
          {currencies.length > 1 && (
            <div className="flex gap-1 rounded-xl bg-gray-100 p-1 shrink-0">
              {currencies.map((cur) => (
                <button
                  key={cur}
                  type="button"
                  id={`year-budget-currency-${cur}`}
                  onClick={() => handleCurrencySelect(cur)}
                  className={`min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                    cur === selectedCurrency
                      ? 'bg-white text-violet-700 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {getCurrencySymbol(cur)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Legend مصغر للأشهر الأكثر إنفاقاً */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-2 pb-2 border-b border-gray-50 min-h-[32px]">
          {topMonths.length > 0 ? (
            topMonths.map((m) => (
              <span
                key={m.monthIndex}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-gray-600 bg-gray-50 border border-gray-100"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: MONTH_COLORS[m.monthIndex % MONTH_COLORS.length] }}
                />
                <span>{m.monthName}</span>
                <span className="text-xs font-bold text-violet-600 tabular-nums">{formatNumber(m.percentage)}%</span>
              </span>
            ))
          ) : (
            <span className="text-xs text-gray-500">12 شهراً من يناير إلى ديسمبر</span>
          )}
        </div>
      </div>

      {/* Donut Chart */}
      <div className="my-auto">
        <DonutChart
          slices={donutSlices}
          centerValue={`${fmt(total)}`}
          centerLabel={`ميزانية السنة (${currencySymbol})`}
          ariaLabel="رسم دائري لميزانية السنة الشهرية"
          currencySymbol={currencySymbol}
          emptyTitle="لا توجد ميزانية مسجلة"
          emptyDescription="لم يتم تسجيل أي تكاليف للمهام أو الأهداف بهذه العملة."
          showCalloutThreshold={8}
          hideCalloutsOnMobile={true}
        />
      </div>

      {/* Footer Meta */}
      <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-400">
        <span className="flex items-center gap-1">
          <Calendar size={13} />
          السنة المالية الحالية
        </span>
        <span className="font-semibold text-gray-600">
          {formatNumber(currentBudgetData?.tasksCount || 0)} مهمة بميزانية
        </span>
      </div>
    </div>
  );
}
