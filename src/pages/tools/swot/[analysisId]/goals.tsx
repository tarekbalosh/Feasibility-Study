import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/router"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { WorkspaceGuard } from "@/components/workspace/WorkspaceGuard"
import { ToolRouteGuard } from "@/components/tools/ToolRouteGuard"
import { DashboardLayout } from "@/layouts/DashboardLayout"
import { SwotPageShell } from "@/components/tools/swot/SwotPageShell"
import { appendReturnTo, sanitizeReturnTo } from "@/utils/planReturnContext"
import { ReviewGoalsSection, type GoalEditMeta } from "@/components/tools/swot/strategies/ReviewGoalsSection"
import { TaskManagementSection } from "@/components/tools/swot/strategies/TaskManagementSection"
import { useSwotAnalysisRun } from "@/hooks/useSwotAnalysisRun"
import type { SwotStrategyKey } from "@/types/swot"

const SwotGoalsContent: React.FC = () => {
  const router = useRouter()
  const rawId = router.query.analysisId
  const analysisId = Array.isArray(rawId) ? rawId[0] : rawId
  const returnTo = sanitizeReturnTo(router.query.returnTo)

  const { input, analysis, isLoading, error, updateAnalysis } = useSwotAnalysisRun(
    router.isReady ? analysisId : undefined
  )

  const [showTasksMode, setShowTasksMode] = useState(false)

  // منع الدخول المباشر لصفحة الأهداف قبل المرور بصفحة الاستراتيجيات
  const needsRedirect = Boolean(
    router.isReady &&
      analysisId &&
      !isLoading &&
      analysis &&
      !analysis.strategiesReviewed
  )

  useEffect(() => {
    if (needsRedirect && analysisId) {
      void router.replace(
        appendReturnTo(`/tools/swot/${analysisId}/strategies?reason=strategies-required`, returnTo)
      )
    }
  }, [needsRedirect, analysisId, router, returnTo])

  const smartifiedGoals: Record<string, string> =
    analysis?.smartifiedGoals ?? {}

  const setSmartifiedGoals: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  > = useCallback(
    (updater) => {
      updateAnalysis((prev) => {
        const current = prev.smartifiedGoals ?? {}
        const next = typeof updater === "function" ? updater(current) : updater
        return {
          ...prev,
          smartifiedGoals: next,
        }
      })
    },
    [updateAnalysis]
  )

  const handleUpdateGoalText = useCallback(
    (meta: GoalEditMeta, oldText: string, newText: string) => {
      updateAnalysis((prev) => {
        const nextSmart = { ...(prev.smartifiedGoals ?? {}) }
        if (nextSmart[oldText]) {
          nextSmart[newText] = nextSmart[oldText]
          delete nextSmart[oldText]
        }

        if (meta.type === "traditional") {
          const currentTrad = { ...(prev.traditionalGoals ?? {}) }
          const list = [...(currentTrad[meta.quadrantKey] ?? [])]
          if (list[meta.itemIndex]) {
            list[meta.itemIndex] = { ...list[meta.itemIndex], text: newText }
          }
          currentTrad[meta.quadrantKey] = list
          return {
            ...prev,
            traditionalGoals: currentTrad,
            smartifiedGoals: nextSmart,
          }
        } else {
          const currentStrat = { ...(prev.strategies ?? { so: [], wo: [], st: [], wt: [] }) }
          const list = [...(currentStrat[meta.strategyKey] ?? [])]
          if (meta.itemIndex >= 0 && meta.itemIndex < list.length) {
            list[meta.itemIndex] = newText
          }
          currentStrat[meta.strategyKey] = list
          return {
            ...prev,
            strategies: currentStrat,
            smartifiedGoals: nextSmart,
          }
        }
      })
    },
    [updateAnalysis]
  )

  const goals = analysis?.traditionalGoals ?? {}
  const intersectionStrategies: Record<SwotStrategyKey, string[]> = {
    so: analysis?.strategies?.so ?? [],
    wo: analysis?.strategies?.wo ?? [],
    st: analysis?.strategies?.st ?? [],
    wt: analysis?.strategies?.wt ?? [],
  }

  return (
    <SwotPageShell
      title="استعراض الأهداف"
      currentStep="goals"
      analysisId={analysisId}
      canAccessGoals={Boolean(analysis?.strategiesReviewed)}
      returnTo={returnTo}
      isLoading={!router.isReady || isLoading || needsRedirect}
      error={error}
    >
      {analysis && !needsRedirect && (
        showTasksMode ? (
          <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
              <button
                type="button"
                onClick={() => setShowTasksMode(false)}
                aria-label="العودة إلى استعراض الأهداف"
                className="flex items-center justify-center p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div>
                <h2 className="text-[22px] font-bold text-slate-900">
                  إدارة المهام الاستراتيجية
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  هنا يمكنك تقسيم أهدافك الاستراتيجية إلى مهام تنفيذية وتوزيعها على الفريق.
                </p>
              </div>
            </div>
            <TaskManagementSection
              analysis={analysis}
              runId={analysisId}
              input={input}
              projectName={input.projectName}
              goals={goals}
              intersectionStrategies={intersectionStrategies}
              smartifiedGoals={smartifiedGoals}
              setSmartifiedGoals={setSmartifiedGoals}
              onBack={() => setShowTasksMode(false)}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
              <button
                type="button"
                onClick={() =>
                  analysisId &&
                  void router.push(appendReturnTo(`/tools/swot/${analysisId}/strategies`, returnTo))
                }
                aria-label="العودة إلى الاستراتيجيات"
                className="flex items-center justify-center p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
              <div>
                <h2 className="text-[22px] font-bold text-slate-900">
                  استعراض الأهداف الاستراتيجية
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  قائمة بجميع الأهداف الاستراتيجية التي تم استخراجها وصياغتها من التحليل (الاستراتيجيات التقليدية والتقاطعية).
                </p>
              </div>
            </div>

            <ReviewGoalsSection
              analysis={analysis}
              goals={goals}
              intersectionStrategies={intersectionStrategies}
              smartifiedGoals={smartifiedGoals}
              setSmartifiedGoals={setSmartifiedGoals}
              onUpdateGoalText={handleUpdateGoalText}
              onContinueAsIs={() => setShowTasksMode(true)}
            />

            <div className="mt-10 pt-6 border-t-2 border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  analysisId &&
                  void router.push(appendReturnTo(`/tools/swot/${analysisId}/strategies`, returnTo))
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold rounded-xl shadow-sm transition-colors"
              >
                <ChevronRight className="w-4 h-4 shrink-0" />
                السابق: الاستراتيجيات
              </button>

              <button
                type="button"
                onClick={() => setShowTasksMode(true)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#1A4BE6] hover:bg-[#143BB8] text-white text-sm font-bold rounded-xl shadow-sm transition-colors"
              >
                التالي: إعداد الخطة التشغيلية
                <ChevronLeft className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )
      )}
    </SwotPageShell>
  )
}

export default function SwotGoalsPage() {
  return (
    <WorkspaceGuard>
      <DashboardLayout>
        <ToolRouteGuard slug="swot">
          <SwotGoalsContent />
        </ToolRouteGuard>
      </DashboardLayout>
    </WorkspaceGuard>
  )
}
