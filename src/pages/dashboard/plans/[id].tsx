import React, { useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { usePlan, usePlanSheet } from '@/hooks/usePlans';
import { useToolRuns } from '@/hooks/useToolRuns';
import { useProjects } from '@/hooks/useProjects';
import { useAuth } from '@/context/AuthContext';
import { Briefcase, ArrowRight, AlertCircle } from 'lucide-react';
import PlanSheet from '@/components/plans/PlanSheet';
import { formatNumber } from '@/utils/formatters';

export default function PlanDetails() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { id, source } = router.query;
  const itemId = typeof id === 'string' ? id : '';
  const sourceType = typeof source === 'string' ? source : '';

  const isProjectSource = sourceType === 'project';
  const isToolSource = sourceType === 'tool';
  const isSheetEntity = Boolean(itemId) && !isProjectSource;
  const { data: plan, isLoading: isLoadingPlan, isError: isErrorPlan } = usePlan(
    itemId,
    isSheetEntity && !isToolSource
  );
  const { data: sheet, isLoading: isLoadingSheet } = usePlanSheet(
    isSheetEntity ? itemId : null,
    {},
    isSheetEntity && Boolean(itemId)
  );
  const { data: toolRuns, isLoading: isLoadingRuns } = useToolRuns({
    enabled: Boolean(itemId) && isAuthenticated,
  });
  const { data: projects, isLoading: isLoadingProjects } = useProjects();

  const matchedToolRun = useMemo(() => {
    if (isProjectSource || !toolRuns || !itemId) return null;
    return toolRuns.find((r) => r.id === itemId || r.plan?.id === itemId) ?? null;
  }, [isProjectSource, toolRuns, itemId]);

  const matchedProject = useMemo(() => {
    if (!isProjectSource || !projects || !itemId) return null;
    return projects.find((p) => p.id === itemId) ?? null;
  }, [isProjectSource, projects, itemId]);

  const isLoading =
    (isSheetEntity && isLoadingPlan && isLoadingRuns && isLoadingSheet) ||
    (isProjectSource && isLoadingProjects);

  const displayTitle = plan?.name ?? matchedToolRun?.title ?? sheet?.plan?.name ?? matchedProject?.name;

  const displayDescription = plan?.description ?? matchedToolRun?.summary ?? matchedProject?.description;

  const rawDepartment = plan?.department?.name ?? matchedToolRun?.department?.name ?? sheet?.plan?.department?.name;
  const displayDepartment =
    rawDepartment && rawDepartment.trim() !== '' && rawDepartment.trim() !== '—'
      ? rawDepartment
      : undefined;

  const breadcrumbOverrides = useMemo(() => {
    const overrides: Record<string, string> = {
      plans: 'التخطيط',
    };
    if (itemId && displayTitle) {
      overrides[itemId] = displayTitle;
    }
    return overrides;
  }, [itemId, displayTitle]);

  const hasEntity = Boolean(plan || matchedToolRun || sheet?.plan || matchedProject);

  return (
    <DashboardLayout breadcrumbOverrides={breadcrumbOverrides}>
      <Head>
        <title>{displayTitle ? `${displayTitle} - تفاصيل الخطة` : 'تفاصيل الخطة'} - Feasibility Suite</title>
      </Head>

      {/* Header */}
      <div className="mb-6">
        <Link
          href="/dashboard/Plans"
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-emerald-600 mb-4 transition-colors font-medium"
        >
          <ArrowRight size={16} /> العودة إلى قائمة الخطط
        </Link>

        {isLoading ? (
          <div className="flex items-center gap-4 animate-pulse">
            <div className="w-12 h-12 rounded-xl bg-gray-200 shrink-0" />
            <div className="space-y-2 flex-1 max-w-md">
              <div className="h-6 bg-gray-200 rounded-lg w-2/3" />
              <div className="h-4 bg-gray-100 rounded-lg w-1/3" />
            </div>
          </div>
        ) : isErrorPlan && !hasEntity ? (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-2xl flex items-center gap-3">
            <AlertCircle size={20} className="shrink-0" />
            <span className="font-medium">حدث خطأ أثناء تحميل بيانات الخطة.</span>
          </div>
        ) : hasEntity ? (
          <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                    <Briefcase size={24} />
                  </div>
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{displayTitle}</h1>
                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-gray-500 mt-1">
                      {plan?.status && (
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                            plan.status === 'active'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {plan.status === 'active' ? 'نشطة' : plan.status}
                        </span>
                      )}
                      {displayDepartment && (
                        <>
                          {plan?.status && <span>•</span>}
                          <span>قسم: {displayDepartment}</span>
                        </>
                      )}
                      {sheet?.summary && (
                        <>
                          <span>•</span>
                          <span>{formatNumber(sheet.summary.totalGoals)} هدف</span>
                          <span>•</span>
                          <span>{formatNumber(sheet.summary.totalTasks)} مهمة</span>
                          <span>•</span>
                          <span>الإنجاز: {formatNumber(sheet.summary.avgProgress ?? 0)}%</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {displayDescription && (
                  <p className="text-gray-600 text-sm mt-3 max-w-4xl leading-relaxed text-right">{displayDescription}</p>
                )}
              </div>
              <Link
                id="plan-browse-tools"
                href={plan ? `/tools?planId=${plan.id}` : '/tools'}
                className="shrink-0 inline-flex items-center gap-2 border border-gray-300 bg-white text-gray-700 px-4 py-2 rounded-xl text-sm font-medium hover:border-emerald-500 hover:text-emerald-700 transition-colors self-start"
              >
                تصفح الأدوات للبدء
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-8 text-center">
            <p className="text-gray-600 font-medium">لم يتم العثور على الخطة.</p>
          </div>
        )}
      </div>

      {/* الجدول الشامل بنمط Excel */}
      <div className="pb-16">
        <PlanSheet
          planId={isSheetEntity ? itemId : null}
          sourceRunId={isProjectSource && itemId ? itemId : undefined}
          planName={displayTitle}
          departmentName={displayDepartment}
          members={plan ? (plan.members ?? []).map((m: any) => ({ id: m.id, name: m.name })) : []}
          toolRunsCount={plan ? toolRuns?.length : matchedToolRun ? 1 : undefined}
        />
      </div>
    </DashboardLayout>
  );
}
