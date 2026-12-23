import React, { useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { usePlan, usePlanSheet, useDeletePlan } from '@/hooks/usePlans';
import { useToolRuns, useDeleteToolRun } from '@/hooks/useToolRuns';
import { useProjects } from '@/hooks/useProjects';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { Briefcase, ArrowRight, AlertCircle, Sparkles, Pencil, Trash2 } from 'lucide-react';
import PlanSheet from '@/components/plans/PlanSheet';
import { AiPlanDraftModal } from '@/components/plans/AiPlanDraftModal';
import {
  EditPlanModal,
  PLAN_STATUS_LABELS,
  PLAN_STATUS_STYLES,
} from '@/components/plans/EditPlanModal';
import { EditToolRunModal } from '@/components/plans/EditToolRunModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { formatNumber } from '@/utils/formatters';

export default function PlanDetails() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { workspace } = useWorkspace();
  const isAdmin = workspace?.role === 'owner' || workspace?.role === 'admin';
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
  const [isDraftModalOpen, setIsDraftModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isEditRunModalOpen, setIsEditRunModalOpen] = useState(false);
  const [isDeleteRunConfirmOpen, setIsDeleteRunConfirmOpen] = useState(false);
  const deletePlan = useDeletePlan();
  const deleteToolRun = useDeleteToolRun();

  const resolvedPlanId =
    !isProjectSource
      ? (plan?.id ?? sheet?.plan?.id ?? matchedToolRun?.plan?.id ?? '')
      : '';
  const canManagePlan = Boolean(
    resolvedPlanId && (plan?.access?.canManage ?? sheet?.access?.canManage)
  );
  const canManageStandaloneRun = Boolean(
    !resolvedPlanId &&
      matchedToolRun &&
      (isAdmin || (user?.id && matchedToolRun.user?.id === user.id))
  );

  const handleConfirmDelete = async () => {
    if (!resolvedPlanId) return;
    try {
      await deletePlan.mutateAsync(resolvedPlanId);
      setIsDeleteConfirmOpen(false);
      void router.push('/dashboard/Plans');
    } catch {
      setIsDeleteConfirmOpen(false);
    }
  };

  const handleConfirmDeleteRun = async () => {
    if (!matchedToolRun) return;
    try {
      await deleteToolRun.mutateAsync(matchedToolRun.id);
      setIsDeleteRunConfirmOpen(false);
      void router.push('/dashboard/Plans');
    } catch {
      setIsDeleteRunConfirmOpen(false);
    }
  };

  const goalsWithoutTasksCount = useMemo(() => {
    const rows: any[] = sheet?.rows ?? [];
    const seen = new Set<string>();
    const withTasks = new Set<string>();
    rows.forEach((r) => {
      if (r.goalId) {
        seen.add(r.goalId);
        if (r.taskId) withTasks.add(r.goalId);
      }
    });
    let count = 0;
    seen.forEach((gid) => {
      if (!withTasks.has(gid)) count += 1;
    });
    return count;
  }, [sheet?.rows]);

  const totalGoalsCount = sheet?.summary?.totalGoals ?? 0;
  const canEditPlan = Boolean(plan?.access?.canEditContent ?? sheet?.access?.canEditContent);
  const showAddOrGenerateTasks = canEditPlan && isSheetEntity && totalGoalsCount > 0 && goalsWithoutTasksCount > 0;

  return (
    <DashboardLayout breadcrumbOverrides={breadcrumbOverrides}>
      <Head>
        <title>{displayTitle ? `${displayTitle} - تفاصيل الخطة` : 'تفاصيل الخطة'} - Enterplan</title>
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
                            PLAN_STATUS_STYLES[plan.status] ?? 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {PLAN_STATUS_LABELS[plan.status] ?? plan.status}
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
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
                {showAddOrGenerateTasks ? (
                  <button
                    type="button"
                    id="plan-add-or-generate-tasks"
                    onClick={() => setIsDraftModalOpen(true)}
                    className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm transition-colors"
                  >
                    <Sparkles size={16} />
                    <span>إضافة أو توليد مهام</span>
                  </button>
                ) : canEditPlan && isSheetEntity && totalGoalsCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setIsDraftModalOpen(true)}
                    className="inline-flex items-center gap-2 border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-4 py-2 rounded-xl text-sm font-semibold transition-colors"
                  >
                    <Sparkles size={16} />
                    <span>توليد مسودة مهام بالذكاء الاصطناعي</span>
                  </button>
                ) : (
                  <Link
                    id="plan-browse-tools"
                    href={plan ? `/tools?planId=${plan.id}` : '/tools'}
                    className="inline-flex items-center gap-2 border border-gray-300 bg-white text-gray-700 px-4 py-2 rounded-xl text-sm font-medium hover:border-emerald-500 hover:text-emerald-700 transition-colors"
                  >
                    تصفح الأدوات للبدء
                  </Link>
                )}

                {canManagePlan && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors"
                    >
                      <Pencil size={15} />
                      <span>تعديل الخطة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDeleteConfirmOpen(true)}
                      disabled={deletePlan.isPending}
                      aria-label="حذف الخطة"
                      title="حذف الخطة"
                      className="inline-flex items-center gap-1.5 border border-red-200 bg-white hover:bg-red-50 text-red-600 px-3 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                      <span className="hidden sm:inline">حذف</span>
                    </button>
                  </>
                )}

                {canManageStandaloneRun && matchedToolRun && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsEditRunModalOpen(true)}
                      className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors"
                    >
                      <Pencil size={15} />
                      <span>تعديل الخطة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDeleteRunConfirmOpen(true)}
                      disabled={deleteToolRun.isPending}
                      aria-label="حذف الخطة"
                      title="حذف الخطة"
                      className="inline-flex items-center gap-1.5 border border-red-200 bg-white hover:bg-red-50 text-red-600 px-3 py-2 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                      <span className="hidden sm:inline">حذف</span>
                    </button>
                  </>
                )}
              </div>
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
      {/* نافذة توليد مسودة خطة تشغيلية بالذكاء الاصطناعي ومراجعتها قبل الاعتماد */}
      {isSheetEntity && itemId && (
        <AiPlanDraftModal
          open={isDraftModalOpen}
          onClose={() => setIsDraftModalOpen(false)}
          planId={itemId}
          planName={displayTitle}
          goalsWithoutTasksCount={goalsWithoutTasksCount}
        />
      )}

      {/* نافذة تعديل بيانات الخطة */}
      <EditPlanModal
        open={isEditModalOpen}
        planId={resolvedPlanId || null}
        initialPlan={plan ?? sheet?.plan ?? null}
        onClose={() => setIsEditModalOpen(false)}
      />

      {/* نافذة تأكيد حذف الخطة */}
      <ConfirmDialog
        open={isDeleteConfirmOpen}
        variant="danger"
        title="حذف الخطة التشغيلية"
        message={
          <>
            هل أنت متأكد من حذف الخطة «{displayTitle || 'هذه الخطة'}»؟ سيتم حذف
            الخطة وأهدافها ومهامها نهائيًا.
          </>
        }
        subMessage="ملاحظة: التحليلات والمشاريع المصدرية المرتبطة بهذه الخطة ستبقى محفوظة في القسم ولن تُحذف."
        confirmLabel={deletePlan.isPending ? 'جارٍ الحذف...' : 'حذف الخطة'}
        cancelLabel="إلغاء"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setIsDeleteConfirmOpen(false)}
      />

      {/* نافذة تعديل وحذف التحليل / الخطة غير المرتبطة */}
      <EditToolRunModal
        open={isEditRunModalOpen}
        run={matchedToolRun}
        onClose={() => setIsEditRunModalOpen(false)}
      />
      <ConfirmDialog
        open={isDeleteRunConfirmOpen}
        variant="danger"
        title="حذف الخطة / التحليل"
        message={
          <>
            هل أنت متأكد من حذف «{matchedToolRun?.title || displayTitle || 'هذا العنصر'}»؟
            سيتم حذف التحليل ومهامه المرتبطة نهائيًا.
          </>
        }
        confirmLabel={deleteToolRun.isPending ? 'جارٍ الحذف...' : 'حذف'}
        cancelLabel="إلغاء"
        onConfirm={() => void handleConfirmDeleteRun()}
        onCancel={() => setIsDeleteRunConfirmOpen(false)}
      />
    </DashboardLayout>
  );
}
