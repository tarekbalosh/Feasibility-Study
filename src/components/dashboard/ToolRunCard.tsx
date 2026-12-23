import React from "react"
import Link from "next/link"
import clsx from "clsx"
import { ArrowLeft, Clock, Trash2, User, Edit2, Globe2, Shield } from "lucide-react"
import { getToolBySlug, getToolStartPath } from "@/config/tools.registry"
import { useEnabledTools } from "@/hooks/useEnabledTools"
import type { ToolRunSummary } from "@/types/toolRun"
import { useAuth } from "@/context/AuthContext"
import { useWorkspace } from "@/context/WorkspaceContext"
import { formatDate as formatLatnDate } from "@/utils/formatters"

interface ToolRunCardProps {
  run: ToolRunSummary
  onDelete?: (id: string) => void
  onEditPlan?: (planId: string, planName: string) => void
  onDeletePlan?: (planId: string, planName: string) => void
  onEditToolRun?: (run: ToolRunSummary) => void
  onDeleteToolRun?: (run: ToolRunSummary) => void
  index?: number
  variant?: "project" | "plan"
}

/** تنسيق التاريخ بالعربية — يوم وشهر وسنة بلا وقت */
const formatDate = (value: string): string => {
  return formatLatnDate(value, {
    year: "numeric",
    month: "long",
    day: "numeric",
  })
}

/**
 * بطاقة تحليل محفوظ في لوحة التحكم.
 *
 * الهوية اللونية والأيقونة تُقرأ من سجلّ الأدوات، فالأداة الجديدة
 * تظهر ببطاقتها الصحيحة دون تعديل هنا. الأداة المحذوفة من السجل
 * تعرض بطاقة رمادية محايدة بدل أن تُسقط الصفحة.
 */
export const ToolRunCard: React.FC<ToolRunCardProps> = ({
  run,
  onDelete,
  onEditPlan,
  onDeletePlan,
  onEditToolRun,
  onDeleteToolRun,
  index = 0,
  variant = "project",
}) => {
  const { user } = useAuth()
  const { workspace } = useWorkspace()
  const { isToolEnabled } = useEnabledTools()
  
  const isPlanVariant = variant === "plan"
  const isAdmin = workspace?.role === "owner" || workspace?.role === "admin"
  const isCreator = user?.id === run.user?.id

  const tool = getToolBySlug(run.toolSlug)
  const resolvedSlug = tool?.slug || (typeof run.toolSlug === "string" ? run.toolSlug.trim().toLowerCase() : undefined)
  const toolDisabled = Boolean(resolvedSlug && !isToolEnabled(resolvedSlug))
  const canManage = !isPlanVariant && (isAdmin || isCreator) && !toolDisabled
  const canManagePlanCard =
    isPlanVariant && isAdmin && Boolean(run.plan?.id) && Boolean(onEditPlan || onDeletePlan)
  const canManageStandalonePlanCard =
    isPlanVariant &&
    !run.plan?.id &&
    (isAdmin || isCreator) &&
    Boolean(onEditToolRun || onDeleteToolRun)
  const Icon = tool?.icon ?? (resolvedSlug === "pest" ? Globe2 : resolvedSlug === "porter" ? Shield : undefined)
  const toolName = tool?.name ?? (resolvedSlug === "pest" ? "تحليل PEST" : resolvedSlug === "porter" ? "تحليل قوى بورتر" : "أداة غير معروفة")
  const openHref =
    isPlanVariant || (!isAdmin && !isCreator)
      ? `/dashboard/plans/${run.plan?.id || run.id}`
      : resolvedSlug
      ? `${getToolStartPath(resolvedSlug)}?run=${run.id}`
      : undefined

  return (
    <div
      className="group relative flex flex-col bg-white rounded-2xl border border-gray-200 p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-gray-300 animate-fade-in-up"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      {/* الترويسة — أيقونة الأداة واسمها */}
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={clsx(
              "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border",
              tool
                ? [tool.accent.bg, tool.accent.border, tool.accent.text]
                : resolvedSlug === "pest"
                ? "bg-emerald-50 border-emerald-100 text-emerald-600"
                : resolvedSlug === "porter"
                ? "bg-teal-50 border-teal-100 text-teal-600"
                : "bg-gray-50 border-gray-200 text-gray-400"
            )}
          >
            {Icon ? <Icon className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          </span>
          <span className="flex flex-col min-w-0">
            <span className="text-[11px] font-bold text-gray-400 truncate">
              {toolName}
            </span>
            <h3 className="font-bold text-gray-900 truncate" title={run.title}>
              {run.title}
            </h3>
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 transition-opacity">
          {canManage && (
            <>
              {openHref && (
                <Link
                  href={openHref}
                  className="p-1.5 rounded-lg text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors"
                  title={`تعديل ${run.title}`}
                >
                  <Edit2 size={16} />
                </Link>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(run.id)}
                  aria-label={`حذف ${run.title}`}
                  title="حذف"
                  className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </>
          )}
          {canManagePlanCard && run.plan?.id && (
            <>
              {onEditPlan && (
                <button
                  type="button"
                  onClick={() => onEditPlan(run.plan!.id, run.plan!.name)}
                  aria-label={`تعديل خطة ${run.plan.name}`}
                  title="تعديل الخطة"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#1A4BE6] hover:bg-indigo-50 transition-colors"
                >
                  <Edit2 size={16} />
                </button>
              )}
              {onDeletePlan && (
                <button
                  type="button"
                  onClick={() => onDeletePlan(run.plan!.id, run.plan!.name)}
                  aria-label={`حذف خطة ${run.plan.name}`}
                  title="حذف الخطة"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </>
          )}
          {canManageStandalonePlanCard && (
            <>
              {onEditToolRun && (
                <button
                  type="button"
                  onClick={() => onEditToolRun(run)}
                  aria-label={`تعديل ${run.title}`}
                  title="تعديل"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-[#1A4BE6] hover:bg-indigo-50 transition-colors"
                >
                  <Edit2 size={16} />
                </button>
              )}
              {onDeleteToolRun && (
                <button
                  type="button"
                  onClick={() => onDeleteToolRun(run)}
                  aria-label={`حذف ${run.title}`}
                  title="حذف"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* الملخّص */}
      <p className="text-sm text-gray-500 leading-relaxed line-clamp-2 min-h-[2.5rem] mb-4">
        {run.summary || "تحليل محفوظ — افتحه لعرض التفاصيل الكاملة."}
      </p>

      {/* Tags: Plan / Department */}
      {(toolDisabled || run.plan || run.department) && (
        <div className="flex flex-wrap gap-2 mb-3">
          {toolDisabled && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
              الأداة معطلة
            </span>
          )}
          {run.plan && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-600 border border-emerald-100">
              خطة: {run.plan.name}
            </span>
          )}
          {!run.plan && run.department?.name && run.department.name.trim() !== "—" && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-50 text-blue-600 border border-blue-100">
              قسم: {run.department.name}
            </span>
          )}
        </div>
      )}

      {/* التذييل — من أنشأه ومتى */}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-400">
        <span className="flex items-center gap-1.5 min-w-0">
          <User size={13} className="shrink-0" />
          <span className="truncate">{run.user?.name ?? "—"}</span>
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          <Clock size={13} />
          {formatDate(run.updatedAt)}
        </span>
      </div>

      {/* فتح التحليل أو الخطة — الأدوات التي لم تعد في السجل لا رابط لها */}
      {openHref && (
        <Link
          href={openHref}
          className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
        >
          {isPlanVariant ? "فتح الخطة" : "فتح التحليل"}
          <ArrowLeft className="w-4 h-4" />
        </Link>
      )}
    </div>
  )
}

export default ToolRunCard
