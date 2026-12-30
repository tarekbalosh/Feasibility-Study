import React, { useState } from 'react';
import { CheckCircle2, ListFilter } from 'lucide-react';
import { DonutChart, type DonutSlice } from './DonutChart';
import { TaskDetailModal, type TaskItemModal } from './TaskDetailModal';
import { formatNumber, formatPercent } from '@/utils/formatters';
import { useIsTouchDevice } from '@/hooks/useIsTouchDevice';

export interface TaskStatusData {
  total: number;
  hasData: boolean;
  segments: {
    key: 'completed' | 'inProgress' | 'notStarted' | 'overdue';
    label: string;
    count: number;
    percentage: number;
    color: string;
    tasks: TaskItemModal[];
  }[];
}

interface TaskStatusDonutCardProps {
  data?: TaskStatusData;
}

export function TaskStatusDonutCard({ data }: TaskStatusDonutCardProps) {
  const [activeModalKey, setActiveModalKey] = useState<'completed' | 'inProgress' | 'notStarted' | 'overdue' | 'all' | null>(null);
  const isTouch = useIsTouchDevice();
  const actionVerb = isTouch ? 'اضغط' : 'انقر';

  const segments = data?.segments || [];
  const total = data?.total || 0;

  const donutSlices: DonutSlice[] = segments.map((s) => ({
    key: s.key,
    label: s.label,
    value: s.count,
    displayValue: `${formatNumber(s.count)} مهمة`,
    percentage: s.percentage,
    color: s.color,
  }));

  const activeSegment = segments.find((s) => s.key === activeModalKey);

  return (
    <div className="relative flex flex-col justify-between bg-white rounded-3xl border border-gray-100 p-4 sm:p-6 shadow-sm hover:shadow-md transition-shadow font-sans">
      {/* Card Header */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3.5 sm:mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
              <CheckCircle2 size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-gray-900 text-base truncate">حالة المهام</h3>
              <p className="text-xs text-gray-500">توزيع المهام بحسب حالة إنجازها</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveModalKey('all')}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center text-xs font-bold text-gray-600 hover:text-indigo-600 bg-gray-50 hover:bg-indigo-50/80 px-3 sm:px-2.5 py-1 rounded-xl border border-gray-100 transition-colors cursor-pointer shrink-0"
            title={`${actionVerb} لعرض وتصفية جميع المهام`}
          >
            {formatNumber(total)} مهمة
          </button>
        </div>

        {/* Legend — شبكة 2×2 على الجوال مع النسب المئوية، وصف مرن على سطح المكتب */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center sm:justify-center gap-2 mb-2 pb-2.5 border-b border-gray-100 sm:border-gray-50">
          {segments.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setActiveModalKey(s.key)}
              className="min-h-[44px] sm:min-h-0 flex flex-col sm:flex-row items-start sm:items-center justify-center sm:justify-start gap-0.5 sm:gap-1.5 px-2.5 py-2 sm:py-1 rounded-xl sm:rounded-lg text-xs font-semibold text-gray-700 bg-gray-50/80 sm:bg-transparent border border-gray-100 sm:border-transparent hover:bg-gray-100/80 transition-colors cursor-pointer group min-w-0 text-start"
              title={`${actionVerb} لعرض المهام (${s.label})`}
            >
              <span className="flex items-center gap-1.5 min-w-0 w-full sm:w-auto">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 transition-transform group-hover:scale-125"
                  style={{ backgroundColor: s.color }}
                />
                <span className="truncate">{s.label}</span>
              </span>
              <span className="text-xs font-bold text-gray-500 shrink-0 tabular-nums ps-4 sm:ps-0">
                ({formatNumber(s.count)})
                <span className="sm:hidden text-gray-400 font-semibold ms-1.5">
                  {formatPercent(s.percentage)}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Donut Chart */}
      <div className="my-auto py-1 sm:py-0">
        <DonutChart
          slices={donutSlices}
          centerValue={formatNumber(total)}
          centerLabel="إجمالي المهام"
          ariaLabel="رسم دائري لحالة المهام"
          hoverSuffix={`${actionVerb} للتفاصيل`}
          emptyTitle="لا توجد مهام بعد"
          emptyDescription="لم يتم العثور على أي مهام مسندة في هذا النطاق."
          hideCalloutsOnMobile={true}
          onSliceClick={(slice) => {
            setActiveModalKey(slice.key as any);
          }}
        />
      </div>

      {/* Hint Footer */}
      <button
        type="button"
        onClick={() => setActiveModalKey('all')}
        className="mt-2 sm:mt-3 pt-2.5 sm:pt-3 min-h-[44px] sm:min-h-0 border-t border-gray-100 sm:border-gray-50 flex items-center justify-center gap-1.5 text-xs text-gray-500 hover:text-indigo-600 transition-colors w-full cursor-pointer"
        title={`${actionVerb} لعرض وتصفية المهام`}
      >
        <ListFilter size={14} className="shrink-0" />
        <span>{actionVerb} على أي شريحة لعرض وتصفية قائمة المهام</span>
      </button>

      {/* Modal تفاصيل المهام */}
      {activeModalKey && (
        <TaskDetailModal
          isOpen={Boolean(activeModalKey)}
          onClose={() => setActiveModalKey(null)}
          statusKey={activeModalKey}
          statusTitle={activeSegment ? `مهام: ${activeSegment.label}` : 'جميع المهام'}
          tasks={activeSegment?.tasks || []}
          allSegments={segments}
        />
      )}
    </div>
  );
}
