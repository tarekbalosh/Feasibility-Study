import React, { useCallback, useState } from "react"
import { useRouter } from "next/router"
import { WorkspaceGuard } from "@/components/workspace/WorkspaceGuard"
import { ToolRouteGuard } from "@/components/tools/ToolRouteGuard"
import { SwotPageShell } from "@/components/tools/swot/SwotPageShell"
import {
  SwotStrategiesSection,
  type TraditionalGoalsMap,
} from "@/components/tools/swot/strategies/SwotStrategiesSection"
import { useSwotAnalysisRun } from "@/hooks/useSwotAnalysisRun"
import type { SwotStrategyKey } from "@/types/swot"

const SwotStrategiesContent: React.FC = () => {
  const router = useRouter()
  const rawId = router.query.analysisId
  const analysisId = Array.isArray(rawId) ? rawId[0] : rawId
  const redirectedReason = router.query.reason

  const { input, analysis, isLoading, error, updateAnalysis, persistNow } =
    useSwotAnalysisRun(router.isReady ? analysisId : undefined)

  const [isNavigating, setIsNavigating] = useState(false)

  const goals: TraditionalGoalsMap = analysis?.traditionalGoals ?? {}

  const setGoals: React.Dispatch<React.SetStateAction<TraditionalGoalsMap>> =
    useCallback(
      (updater) => {
        updateAnalysis((prev) => {
          const current = prev.traditionalGoals ?? {}
          const next =
            typeof updater === "function" ? updater(current) : updater
          return {
            ...prev,
            traditionalGoals: next,
            strategiesReviewed: true,
          }
        })
      },
      [updateAnalysis]
    )

  const intersectionStrategies: Record<SwotStrategyKey, string[]> = {
    so: analysis?.strategies?.so ?? [],
    wo: analysis?.strategies?.wo ?? [],
    st: analysis?.strategies?.st ?? [],
    wt: analysis?.strategies?.wt ?? [],
  }

  const setIntersectionStrategies: React.Dispatch<
    React.SetStateAction<Record<SwotStrategyKey, string[]>>
  > = useCallback(
    (updater) => {
      updateAnalysis((prev) => {
        const current: Record<SwotStrategyKey, string[]> = {
          so: prev.strategies?.so ?? [],
          wo: prev.strategies?.wo ?? [],
          st: prev.strategies?.st ?? [],
          wt: prev.strategies?.wt ?? [],
        }
        const next = typeof updater === "function" ? updater(current) : updater
        return {
          ...prev,
          strategies: next,
          strategiesReviewed: true,
        }
      })
    },
    [updateAnalysis]
  )

  const handleBackToResults = () => {
    if (!analysisId) return
    void router.push(`/tools/swot/start?run=${analysisId}`)
  }

  const handleNextToGoals = async () => {
    if (!analysisId || !analysis) return
    setIsNavigating(true)
    const nextAnalysis = { ...analysis, strategiesReviewed: true }
    await persistNow(input, nextAnalysis)
    await router.push(`/tools/swot/${analysisId}/goals`)
  }

  const notice =
    redirectedReason === "strategies-required"
      ? "يرجى استعراض الاستراتيجيات أو توليدها أولاً قبل الانتقال إلى صفحة استعراض الأهداف."
      : null

  return (
    <SwotPageShell
      title="الاستراتيجيات"
      currentStep="strategies"
      analysisId={analysisId}
      canAccessGoals={Boolean(analysis?.strategiesReviewed)}
      isLoading={!router.isReady || isLoading}
      error={error}
      notice={notice}
    >
      {analysis && (
        <SwotStrategiesSection
          analysis={analysis}
          goals={goals}
          setGoals={setGoals}
          intersectionStrategies={intersectionStrategies}
          setIntersectionStrategies={setIntersectionStrategies}
          onBackToResults={handleBackToResults}
          onNextToGoals={handleNextToGoals}
          isNavigating={isNavigating}
        />
      )}
    </SwotPageShell>
  )
}

export default function SwotStrategiesPage() {
  return (
    <WorkspaceGuard>
      <ToolRouteGuard slug="swot">
        <SwotStrategiesContent />
      </ToolRouteGuard>
    </WorkspaceGuard>
  )
}
