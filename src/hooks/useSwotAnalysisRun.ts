import { useCallback, useEffect, useRef, useState } from "react"
import { withReportDefaults } from "@/utils/swotReport"
import { toSwotItems } from "@/utils/swotSelections"
import * as toolRunsService from "@/services/toolRuns.service"
import type { SwotAnalysis, SwotInput } from "@/types/swot"

const SESSION_CACHE_PREFIX = "swot-run-cache:"

const emptyInput: SwotInput = {
  projectName: "",
  sector: "",
  description: "",
  targetMarket: "",
  competitors: "",
  stage: "idea",
}

export const normalizeStoredSwotAnalysis = (raw: any): SwotAnalysis =>
  withReportDefaults({
    ...raw,
    strengths: toSwotItems(raw?.strengths),
    weaknesses: toSwotItems(raw?.weaknesses),
    opportunities: toSwotItems(raw?.opportunities),
    threats: toSwotItems(raw?.threats),
  })

export const readSwotRunCache = (
  analysisId: string
): { input: SwotInput; analysis: SwotAnalysis } | null => {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${analysisId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { input?: SwotInput; analysis?: any }
    if (!parsed?.analysis) return null
    return {
      input: { ...emptyInput, ...(parsed.input ?? {}) },
      analysis: normalizeStoredSwotAnalysis(parsed.analysis),
    }
  } catch {
    return null
  }
}

export const writeSwotRunCache = (
  analysisId: string,
  input: SwotInput,
  analysis: SwotAnalysis
): void => {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(
      `${SESSION_CACHE_PREFIX}${analysisId}`,
      JSON.stringify({ input, analysis })
    )
  } catch {
    // ignore storage quota errors
  }
}

/**
 * هوك مشترك لتحميل وحفظ تحليل SWOT عبر معرّفه (analysisId / runId)
 * في الصفحات المستقلة: /tools/swot/[analysisId]/strategies و /goals.
 */
export const useSwotAnalysisRun = (analysisId: string | undefined) => {
  const [input, setInput] = useState<SwotInput>(emptyInput)
  const [analysis, setAnalysis] = useState<SwotAnalysis | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle")

  const latestRef = useRef<{ input: SwotInput; analysis: SwotAnalysis | null; title?: string }>({
    input: emptyInput,
    analysis: null,
  })
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!analysisId) return

    let cancelled = false
    setIsLoading(true)
    setError(null)

    const cached = readSwotRunCache(analysisId)
    if (cached) {
      setInput(cached.input)
      setAnalysis(cached.analysis)
      latestRef.current = { input: cached.input, analysis: cached.analysis }
    }

    toolRunsService
      .getToolRun<SwotInput, SwotAnalysis>(analysisId)
      .then((run) => {
        if (cancelled) return
        if (!run.output) {
          throw new Error("التحليل المحفوظ فارغ أو تالف.")
        }
        const nextInput = run.input ? { ...emptyInput, ...run.input } : emptyInput
        const serverAnalysis = normalizeStoredSwotAnalysis(run.output)

        // ندمج أي بيانات استراتيجيات أحدث من الكاش المحلي إن وُجدت
        const mergedAnalysis: SwotAnalysis = cached
          ? {
              ...serverAnalysis,
              traditionalGoals:
                cached.analysis.traditionalGoals ?? serverAnalysis.traditionalGoals,
              strategies: cached.analysis.strategies ?? serverAnalysis.strategies,
              smartifiedGoals:
                cached.analysis.smartifiedGoals ?? serverAnalysis.smartifiedGoals,
              strategiesReviewed:
                cached.analysis.strategiesReviewed || serverAnalysis.strategiesReviewed,
            }
          : serverAnalysis

        setInput(nextInput)
        setAnalysis(mergedAnalysis)
        latestRef.current = { input: nextInput, analysis: mergedAnalysis, title: run.title || undefined }
        writeSwotRunCache(analysisId, nextInput, mergedAnalysis)
        setSaveState("saved")
        setIsLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        if (cached) {
          setIsLoading(false)
          return
        }
        setError("تعذّر تحميل التحليل المطلوب. قد يكون حُذف أو أنك لا تملك صلاحية الوصول إليه.")
        setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [analysisId])

  const persistNow = useCallback(
    async (nextInput: SwotInput, nextAnalysis: SwotAnalysis): Promise<boolean> => {
      if (!analysisId) return false
      writeSwotRunCache(analysisId, nextInput, nextAnalysis)
      if (typeof window === "undefined" || !window.localStorage.getItem("accessToken")) {
        return false
      }
      setSaveState("saving")
      try {
        await toolRunsService.saveToolRun({
          id: analysisId,
          toolSlug: "swot",
          title: latestRef.current.title?.trim() || nextInput.projectName.trim() || "تحليل SWOT",
          summary: nextAnalysis.summary?.slice(0, 300) || undefined,
          input: nextInput,
          output: nextAnalysis,
        })
        setSaveState("saved")
        return true
      } catch {
        setSaveState("error")
        return false
      }
    },
    [analysisId]
  )

  const updateAnalysis = useCallback(
    (updater: (prev: SwotAnalysis) => SwotAnalysis, immediate = false) => {
      setAnalysis((prev) => {
        if (!prev) return prev
        const next = updater(prev)
        latestRef.current = { ...latestRef.current, input: latestRef.current.input, analysis: next }
        if (analysisId) {
          writeSwotRunCache(analysisId, latestRef.current.input, next)
        }
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
        if (immediate) {
          void persistNow(latestRef.current.input, next)
        } else {
          saveTimerRef.current = setTimeout(() => {
            if (latestRef.current.analysis) {
              void persistNow(latestRef.current.input, latestRef.current.analysis)
            }
          }, 500)
        }
        return next
      })
    },
    [analysisId, persistNow]
  )

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  return {
    input,
    analysis,
    isLoading,
    error,
    saveState,
    updateAnalysis,
    persistNow,
  }
}
