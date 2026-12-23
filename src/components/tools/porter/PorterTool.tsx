import React, { useState, useEffect } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { ArrowRight, Loader2 } from "lucide-react";
import { PorterStart } from "./PorterStart";
import { PorterEditor } from "./PorterEditor";
import { usePorterEditor } from "@/hooks/usePorterEditor";
import { getReturnLabel, sanitizeReturnTo } from "@/utils/planReturnContext";

export const PorterTool: React.FC = () => {
  const router = useRouter();
  const returnTo = sanitizeReturnTo(router.query.returnTo);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    const id = router.query.id || router.query.run;
    if (typeof id === "string" && id !== "start") {
      setSelectedAnalysisId(id);
    } else {
      setSelectedAnalysisId(null);
    }
  }, [router.isReady, router.query.id, router.query.run]);

  const handleSelect = (id: string) => {
    setSelectedAnalysisId(id);
    router.push(
      {
        pathname: router.pathname,
        query: { ...router.query, id },
      },
      undefined,
      { shallow: true }
    );
  };

  const handleBack = () => {
    setSelectedAnalysisId(null);
    const nextQuery = { ...router.query };
    delete nextQuery.id;
    delete nextQuery.run;
    router.push(
      {
        pathname: router.pathname,
        query: nextQuery,
      },
      undefined,
      { shallow: true }
    );
  };

  if (!router.isReady) {
    return (
      <div className="py-16 flex items-center justify-center" dir="rtl">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
          <p className="text-sm text-slate-500 font-medium">جارٍ التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="py-2 sm:py-4" dir="rtl">
      <Head>
        <title>تحليل قوى بورتر الخمس | Enterplan</title>
        <meta
          name="description"
          content="حلل البيئة التنافسية لقطاعك وقس مدى جاذبيته عبر قوى بورتر الخمس، يدوياً أو بالتوليد التلقائي."
        />
      </Head>

      {returnTo && (
        <div className="mb-4 print:hidden">
          <Link
            href={returnTo}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 hover:text-teal-600 hover:border-teal-200 transition-all shadow-sm"
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>{getReturnLabel(returnTo)}</span>
          </Link>
        </div>
      )}

      {selectedAnalysisId ? (
        <PorterEditorWrapper analysisId={selectedAnalysisId} onBack={handleBack} />
      ) : (
        <PorterStart onSelectAnalysis={handleSelect} />
      )}
    </div>
  );
};

const PorterEditorWrapper: React.FC<{
  analysisId: string;
  onBack: () => void;
}> = ({ analysisId, onBack }) => {
  const editor = usePorterEditor(analysisId);
  return <PorterEditor editor={editor} onBackToList={onBack} />;
};

export default PorterTool;
