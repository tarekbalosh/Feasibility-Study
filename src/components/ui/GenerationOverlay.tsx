import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, ArrowRight, Check, RotateCcw, Sparkles } from "lucide-react";

export type GenerationOverlayStatus = "generating" | "success" | "error";

export interface GenerationOverlayProps {
  open: boolean;
  status: GenerationOverlayStatus;
  title?: string;
  steps?: string[];
  successTitle?: string;
  errorTitle?: string;
  errorDetail?: string;
  isTransitioningOut?: boolean;
  onRetry?: () => void;
  onBack?: () => void;
}

const DEFAULT_STEPS = [
  "نحلل الأهداف والمهام",
  "نرتب الأولويات والمسؤوليات",
  "نحسب الموازنة ونسب الإنجاز",
  "نجهز خطتك للعرض",
];

export const GenerationOverlay: React.FC<GenerationOverlayProps> = ({
  open,
  status,
  title = "جارٍ إنشاء خطتك...",
  steps = DEFAULT_STEPS,
  successTitle = "تم إنشاء خطتك بنجاح",
  errorTitle = "تعذّر إنشاء الخطة، حاول مرة أخرى",
  errorDetail,
  isTransitioningOut = false,
  onRetry,
  onBack,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(15);
  const [reducedMotion, setReducedMotion] = useState(false);

  // التحقق من تفضيل تقليل الحركة
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  // تعطيل التمرير في الخلفية وحصر التركيز داخل الشاشة
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    const prevActive = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";

    const focusTimer = setTimeout(() => {
      containerRef.current?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && containerRef.current) {
        const focusable = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) {
          e.preventDefault();
          containerRef.current.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === containerRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      prevActive?.focus?.();
    };
  }, [open]);

  // تناوب رسائل المراحل وتحديث شريط التقدم
  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      setProgress(15);
      return;
    }

    if (status === "success") {
      setStepIndex(Math.max(0, steps.length - 1));
      setProgress(100);
      return;
    }

    if (status === "error") {
      return;
    }

    setStepIndex(0);
    setProgress(reducedMotion ? 50 : 18);

    const stepInterval = setInterval(() => {
      setStepIndex((prev) => (prev + 1 < steps.length ? prev + 1 : prev));
    }, 1700);

    const progressInterval = reducedMotion
      ? undefined
      : setInterval(() => {
          setProgress((prev) => {
            if (prev >= 92) return prev;
            const increment = prev < 50 ? 9 : prev < 75 ? 5 : 2;
            return Math.min(92, prev + increment);
          });
        }, 450);

    return () => {
      clearInterval(stepInterval);
      if (progressInterval) clearInterval(progressInterval);
    };
  }, [open, status, steps.length, reducedMotion]);

  if (!open) return null;

  const activeMessage =
    status === "success"
      ? successTitle
      : status === "error"
      ? errorDetail || "لم نتمكن من إكمال إنشاء الخطة حاليًا، وتظل أهدافك ومهامك محفوظة."
      : steps[stepIndex] || steps[0];

  return (
    <div
      dir="rtl"
      className={clsx(
        "fixed inset-0 z-[220] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md transition-opacity duration-300 motion-reduce:transition-none",
        isTransitioningOut ? "opacity-0" : "opacity-100"
      )}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-busy={status === "generating"}
        className={clsx(
          "relative w-[92%] max-w-[440px] rounded-[24px] bg-white/95 dark:bg-slate-900/95 border border-indigo-100/80 dark:border-slate-800 p-7 sm:p-8 shadow-[0_24px_60px_-12px_rgba(84,82,246,0.22),0_8px_24px_-4px_rgba(15,23,42,0.12)] text-center outline-none transition-all duration-300 motion-reduce:transition-none",
          isTransitioningOut
            ? "scale-95 opacity-0"
            : "animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none"
        )}
      >
        {/* الشعار / الأيقونة التفاعلية في المنتصف */}
        <div className="relative mx-auto mb-6 flex h-24 w-24 items-center justify-center">
          {status === "generating" && (
            <>
              <div className="absolute inset-1 rounded-full bg-indigo-400/20 blur-xl animate-pulse motion-reduce:animate-none" />
              {!reducedMotion && (
                <svg
                  className="absolute inset-0 h-24 w-24 animate-spin"
                  style={{ animationDuration: "2.2s" }}
                  viewBox="0 0 96 96"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="gen-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#5452F6" />
                      <stop offset="60%" stopColor="#8B5CF6" />
                      <stop offset="100%" stopColor="#5452F6" stopOpacity="0.1" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="48"
                    cy="48"
                    r="44"
                    stroke="url(#gen-ring-grad)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray="190 90"
                  />
                </svg>
              )}
              <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5452F6] to-violet-600 text-white shadow-lg shadow-indigo-500/30 animate-pulse motion-reduce:animate-none">
                <Sparkles className="h-8 w-8" />
              </div>
            </>
          )}

          {status === "success" && (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-4 ring-emerald-100 animate-in zoom-in-75 duration-300 motion-reduce:animate-none">
              <Check className="h-10 w-10" strokeWidth={2.5} />
            </div>
          )}

          {status === "error" && (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-4 ring-amber-100 animate-in zoom-in-75 duration-200 motion-reduce:animate-none">
              <AlertTriangle className="h-10 w-10" />
            </div>
          )}
        </div>

        {/* العنوان الثابت */}
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mb-2">
          {status === "success"
            ? successTitle
            : status === "error"
            ? errorTitle
            : title}
        </h2>

        {/* السطر النصي المتغير */}
        <p
          key={status === "generating" ? `step-${stepIndex}` : status}
          className="text-sm font-medium text-slate-600 dark:text-slate-300 min-h-[1.5rem] animate-in fade-in duration-300 motion-reduce:animate-none"
        >
          {status === "success" ? "جارٍ الانتقال إلى تفاصيل الخطة..." : activeMessage}
        </p>

        {/* شريط التقدم ونقاط المراحل */}
        {status !== "error" && (
          <div className="mt-6 space-y-3">
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={clsx(
                  "h-full rounded-full transition-all duration-500 motion-reduce:transition-none",
                  status === "success"
                    ? "bg-emerald-500"
                    : "bg-gradient-to-l from-[#5452F6] to-violet-500"
                )}
                style={{ width: `${progress}%` }}
              />
            </div>

            {/* نقاط المراحل */}
            <div className="flex items-center justify-center gap-1.5 pt-1" aria-hidden="true">
              {steps.map((_, idx) => {
                const isDone = status === "success" || idx < stepIndex;
                const isCurrent = status === "generating" && idx === stepIndex;
                return (
                  <span
                    key={idx}
                    className={clsx(
                      "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                      isCurrent
                        ? "w-5 bg-[#5452F6]"
                        : isDone
                        ? "w-2 bg-emerald-500"
                        : "w-1.5 bg-slate-200 dark:bg-slate-700"
                    )}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* أزرار حالة الفشل */}
        {status === "error" && (
          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#5452F6] hover:bg-[#4338CA] text-white text-sm font-bold shadow-md shadow-indigo-500/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5452F6] focus-visible:ring-offset-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة المحاولة</span>
              </button>
            )}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5452F6] focus-visible:ring-offset-2"
              >
                <ArrowRight className="w-4 h-4" />
                <span>رجوع</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default GenerationOverlay;
