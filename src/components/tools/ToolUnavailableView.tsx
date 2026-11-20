import React from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { ArrowRight, LayoutDashboard, Wrench } from "lucide-react";

interface ToolUnavailableViewProps {
  toolName?: string;
}

export const ToolUnavailableView: React.FC<ToolUnavailableViewProps> = ({
  toolName,
}) => {
  const router = useRouter();

  return (
    <div
      dir="rtl"
      className="min-h-[70vh] flex items-center justify-center px-4 py-12 bg-slate-50/60"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200/80 shadow-lg p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 ring-4 ring-amber-100/70 flex items-center justify-center mx-auto mb-5">
          <Wrench className="w-8 h-8" />
        </div>

        <h1 className="text-xl font-extrabold text-slate-900 mb-2">
          الأداة غير متاحة حاليًا
        </h1>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          {toolName ? (
            <>
              تم إيقاف أداة <span className="font-bold text-slate-800">{toolName}</span> مؤقتًا من قِبل إدارة المنصة.
            </>
          ) : (
            "تم إيقاف هذه الأداة مؤقتًا من قِبل إدارة المنصة."
          )}{" "}
          تبقى مشاريعك ونتائجك السابقة محفوظة ويمكنك استعراضها من لوحة التحكم.
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#5452F6] hover:bg-[#4338CA] text-white text-sm font-bold shadow-sm transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>

          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold transition-colors"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>لوحة التحكم</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ToolUnavailableView;
