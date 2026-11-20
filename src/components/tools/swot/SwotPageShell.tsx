import React from "react"
import Head from "next/head"
import Link from "next/link"
import { AlertCircle, Grid2x2, Loader2 } from "lucide-react"
import { Breadcrumb } from "@/components/Breadcrumb"
import { SwotFlowStepper, type SwotFlowStep } from "./SwotFlowStepper"

interface SwotPageShellProps {
  title: string
  currentStep: SwotFlowStep
  analysisId?: string | null
  canAccessGoals?: boolean
  isLoading?: boolean
  error?: string | null
  notice?: string | null
  children: React.ReactNode
}

export const SwotPageShell: React.FC<SwotPageShellProps> = ({
  title,
  currentStep,
  analysisId,
  canAccessGoals = false,
  isLoading = false,
  error = null,
  notice = null,
  children,
}) => {
  return (
    <div
      className="bg-gray-50 min-h-screen py-6 sm:py-12 px-3 sm:px-6 lg:px-8"
      dir="rtl"
    >
      <Head>
        <title>{title} | أداة تحليل SWOT الذكية | Feasibility Suite</title>
        <meta name="robots" content="noindex" />
      </Head>

      <div className="max-w-5xl mx-auto">
        <Breadcrumb />

        {/* الترويسة */}
        <div className="text-center mb-8 print:hidden mt-4">
          <div className="flex items-center justify-center gap-3 mb-3">
            <span className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center">
              <Grid2x2 className="w-6 h-6" />
            </span>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900">
              أداة تحليل SWOT الذكية
            </h1>
          </div>
          <p className="text-slate-500 text-base sm:text-lg">
            صِف مشروعك، وسنبني لك مصفوفة رباعية واستراتيجيات عملية مستخرجة منها.
          </p>
        </div>

        <SwotFlowStepper
          currentStep={currentStep}
          analysisId={analysisId}
          canAccessGoals={canAccessGoals}
        />

        {notice && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl border border-gray-100 p-4 sm:p-6 md:p-10 print:shadow-none print:border-none print:p-0 print:rounded-none">
          {isLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-4">
              <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
              <p className="text-sm text-slate-500 font-medium">
                جارٍ تحميل بيانات التحليل…
              </p>
            </div>
          ) : error ? (
            <div className="py-16 text-center flex flex-col items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center border border-red-100">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-sm sm:text-base font-medium text-slate-700 max-w-md">
                {error}
              </p>
              <Link
                href="/tools/swot/start"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition-colors"
              >
                العودة إلى أداة SWOT
              </Link>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  )
}
