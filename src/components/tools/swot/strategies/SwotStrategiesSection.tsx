import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Shield } from "lucide-react";
import clsx from "clsx";
import type { SwotAnalysis, SwotStrategyKey } from "@/types/swot";
import { IntersectionStrategiesTab } from "./IntersectionStrategiesTab";
import { TraditionalStrategiesTab } from "./TraditionalStrategiesTab";

export type TraditionalGoalsMap = Record<string, { text: string; isAi: boolean }[]>;

interface SwotStrategiesSectionProps {
  analysis: SwotAnalysis;
  goals: TraditionalGoalsMap;
  setGoals: React.Dispatch<React.SetStateAction<TraditionalGoalsMap>>;
  intersectionStrategies: Record<SwotStrategyKey, string[]>;
  setIntersectionStrategies: React.Dispatch<React.SetStateAction<Record<SwotStrategyKey, string[]>>>;
  onBackToResults: () => void;
  onNextToGoals: () => void;
  isNavigating?: boolean;
}

type TabType = "intersection" | "traditional";

export const SwotStrategiesSection: React.FC<SwotStrategiesSectionProps> = ({
  analysis,
  goals,
  setGoals,
  intersectionStrategies,
  setIntersectionStrategies,
  onBackToResults,
  onNextToGoals,
  isNavigating = false,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>("traditional");

  return (
    <div className="flex flex-col gap-4" dir="rtl">
      <div className="flex flex-col gap-1.5 mb-4">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center p-2.5 bg-indigo-50/80 text-indigo-600 rounded-xl shadow-sm ring-1 ring-indigo-500/10">
            <Shield className="w-5 h-5" />
          </span>
          <h3 className="text-[22px] font-bold text-slate-800 tracking-tight">
            استراتيجيات التعامل مع تحليل SWOT
          </h3>
        </div>
        <p className="text-[15px] text-slate-500 leading-relaxed max-w-2xl text-right">
          اختر الأسلوب الذي يناسبك لتوليد الأهداف
        </p>
      </div>

      <div className="border-b border-slate-200">
        <nav className="-mb-px flex flex-wrap gap-6 sm:gap-8" aria-label="Tabs">
          <button
            type="button"
            onClick={() => setActiveTab("traditional")}
            className={clsx(
              "whitespace-nowrap pb-4 px-1 border-b-2 font-bold text-sm transition-all duration-200",
              activeTab === "traditional"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            )}
          >
            توليد الأهداف بالطريقة التقليدية
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("intersection")}
            className={clsx(
              "whitespace-nowrap pb-4 px-1 border-b-2 font-bold text-sm transition-all duration-200",
              activeTab === "intersection"
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            )}
          >
            توليد الأهداف باستراتيجية التقاطع
          </button>
        </nav>
      </div>

      <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 px-4 py-3 text-sm text-slate-700 leading-relaxed">
        {activeTab === "traditional"
          ? "في الطريقة التقليدية نولّد هدفًا من كل بند بمفرده: الحفاظ على نقطة قوة أو تعزيزها، معالجة نقطة ضعف، استثمار فرصة، أو الحد من خطر."
          : "في استراتيجية التقاطع نربط بندين لتوليد هدف، مثل استثمار قوة لاقتناص فرصة، أو استخدام فرصة لمعالجة ضعف."}
      </div>

      <div className="mt-2 min-h-[300px]">
        {activeTab === "traditional" && (
          <TraditionalStrategiesTab
            analysis={analysis}
            goals={goals}
            setGoals={setGoals}
          />
        )}
        {activeTab === "intersection" && (
          <IntersectionStrategiesTab
            analysis={analysis}
            strategies={intersectionStrategies}
            setStrategies={setIntersectionStrategies}
          />
        )}
      </div>

      <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToResults}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-sm font-bold rounded-xl shadow-sm transition-colors"
        >
          <ChevronRight className="w-4 h-4 shrink-0" />
          السابق: النتائج
        </button>

        <button
          type="button"
          onClick={onNextToGoals}
          disabled={isNavigating}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-sm transition-colors"
        >
          التالي: استعراض الأهداف
          <ChevronLeft className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};
