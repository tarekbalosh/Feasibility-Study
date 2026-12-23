import React from "react"
import Link from "next/link"
import clsx from "clsx"
import { Check, ChevronLeft } from "lucide-react"
import { appendReturnTo } from "@/utils/planReturnContext"

export type SwotFlowStep = "results" | "strategies" | "goals"

interface SwotFlowStepperProps {
  currentStep: SwotFlowStep
  analysisId?: string | null
  canAccessGoals?: boolean
  returnTo?: string | null
}

const STEPS: { key: SwotFlowStep; number: string; label: string }[] = [
  { key: "results", number: "1", label: "النتائج" },
  { key: "strategies", number: "2", label: "الاستراتيجيات" },
  { key: "goals", number: "3", label: "استعراض الأهداف" },
]

export const SwotFlowStepper: React.FC<SwotFlowStepperProps> = ({
  currentStep,
  analysisId,
  canAccessGoals = false,
  returnTo = null,
}) => {
  const currentIndex = STEPS.findIndex((s) => s.key === currentStep)

  const getStepHref = (step: SwotFlowStep): string | undefined => {
    if (!analysisId) return undefined
    if (step === "results") return appendReturnTo(`/tools/swot/start?run=${analysisId}`, returnTo)
    if (step === "strategies") return appendReturnTo(`/tools/swot/${analysisId}/strategies`, returnTo)
    if (step === "goals" && canAccessGoals) return appendReturnTo(`/tools/swot/${analysisId}/goals`, returnTo)
    return undefined
  }

  return (
    <nav
      aria-label="خطوات تحليل SWOT"
      className="mb-6 print:hidden"
      dir="rtl"
    >
      <ol className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3">
        {STEPS.map((step, index) => {
          const isCurrent = step.key === currentStep
          const isCompleted = index < currentIndex
          const href = !isCurrent ? getStepHref(step.key) : undefined

          const badge = (
            <span
              className={clsx(
                "w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums transition-colors",
                isCurrent
                  ? "bg-indigo-600 text-white"
                  : isCompleted
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-200 text-slate-600"
              )}
            >
              {isCompleted ? <Check className="w-3.5 h-3.5" /> : step.number}
            </span>
          )

          const label = (
            <span
              className={clsx(
                "text-xs sm:text-sm font-bold whitespace-nowrap",
                isCurrent
                  ? "text-indigo-700"
                  : isCompleted
                    ? "text-emerald-700"
                    : "text-slate-500"
              )}
            >
              {step.label}
            </span>
          )

          return (
            <React.Fragment key={step.key}>
              <li>
                {href ? (
                  <Link
                    href={href}
                    className="inline-flex items-center gap-2 rounded-xl px-2.5 py-1 hover:bg-white transition-colors"
                  >
                    {badge}
                    {label}
                  </Link>
                ) : (
                  <span
                    aria-current={isCurrent ? "step" : undefined}
                    className={clsx(
                      "inline-flex items-center gap-2 rounded-xl px-2.5 py-1",
                      isCurrent && "bg-white shadow-sm ring-1 ring-indigo-100"
                    )}
                  >
                    {badge}
                    {label}
                  </span>
                )}
              </li>
              {index < STEPS.length - 1 && (
                <li aria-hidden="true" className="text-slate-300">
                  <ChevronLeft className="w-4 h-4" />
                </li>
              )}
            </React.Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
