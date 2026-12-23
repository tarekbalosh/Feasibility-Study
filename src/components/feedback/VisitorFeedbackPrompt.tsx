import React, { useEffect, useState } from "react"
import { useRouter } from "next/router"
import { X, Send, CheckCircle2, Loader2, MessageSquareHeart } from "lucide-react"
import apiClient from "@/lib/axios"

const EXIT_MODAL_STORAGE_KEY = "enterplan_exit_feedback_shown"
const MOBILE_PROMPT_STORAGE_KEY = "enterplan_mobile_feedback_dismissed"
const EXIT_GRACE_PERIOD_MS = 4000
const MAX_MESSAGE_LENGTH = 500

function safeGetSessionItem(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function safeSetSessionItem(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // تجاهل أخطاء التخزين في التصفح الخاص
  }
}

async function submitPublicFeedback(comment: string, pagePath: string) {
  await apiClient.post(
    "/feedback/public",
    {
      comment: comment.trim(),
      pagePath,
    },
    { skipToast: true, silent: true }
  )
}

/**
 * نافذة ملاحظات اختيارية تظهر على الكمبيوتر فقط عند اتجاه المؤشر
 * لمغادرة الصفحة (Exit-intent) — مرة واحدة في الجلسة دون إعاقة المغادرة.
 */
export const ExitIntentFeedbackModal: React.FC = () => {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    if (safeGetSessionItem(EXIT_MODAL_STORAGE_KEY) === "1") return

    // تفعيل نافذة نية المغادرة على أجهزة سطح المكتب المزوّدة بمؤشر فقط
    const isDesktopPointer =
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      window.innerWidth >= 768
    if (!isDesktopPointer) return

    let armed = false
    const timer = window.setTimeout(() => {
      armed = true
    }, EXIT_GRACE_PERIOD_MS)

    const handleMouseLeave = (e: MouseEvent) => {
      if (!armed) return
      if (safeGetSessionItem(EXIT_MODAL_STORAGE_KEY) === "1") return
      // يتحرك المؤشر لأعلى المتصفح نحو شريط التبويبات/الإغلاق
      if (e.clientY <= 8 && !e.relatedTarget) {
        safeSetSessionItem(EXIT_MODAL_STORAGE_KEY, "1")
        setIsOpen(true)
        document.removeEventListener("mouseleave", handleMouseLeave)
      }
    }

    document.addEventListener("mouseleave", handleMouseLeave)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("mouseleave", handleMouseLeave)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) setIsOpen(false)
    }
    window.addEventListener("keydown", handleEsc)
    return () => window.removeEventListener("keydown", handleEsc)
  }, [isOpen, submitting])

  const handleClose = () => {
    if (submitting) return
    safeSetSessionItem(EXIT_MODAL_STORAGE_KEY, "1")
    setIsOpen(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = message.trim()
    if (!trimmed) {
      setError("اكتب ملاحظتك باختصار قبل الإرسال.")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await submitPublicFeedback(trimmed, router.asPath)
      setSubmitted(true)
      setMessage("")
    } catch {
      setError("تعذّر إرسال ملاحظتك الآن، حاول مرة أخرى لاحقًا.")
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div
      className="hidden md:flex fixed inset-0 z-[70] items-center justify-center p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-feedback-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
        onClick={handleClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[400px] bg-surface rounded-2xl border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3 bg-surface-subtle/60">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center shrink-0">
              <MessageSquareHeart className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <span className="inline-block text-[11px] font-semibold text-brand-blue mb-0.5">
                ملاحظات العملاء
              </span>
              <h3
                id="exit-feedback-title"
                className="text-sm sm:text-base font-bold text-ink leading-snug"
              >
                ساعدنا نطوّر إنتربلان
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق نافذة الملاحظات"
            className="p-1.5 rounded-lg text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          {submitted ? (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="text-base font-bold text-ink">شكرًا لك!</p>
              <p className="text-sm text-ink-secondary leading-relaxed">
                وصلتنا ملاحظتك وسنأخذها بعين الاعتبار لتحسين إنتربلان.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-2 btn-primary px-5 py-2 text-sm"
              >
                إغلاق
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-sm text-ink-secondary leading-relaxed">
                شو الشي اللي كان ممكن يكون أوضح أو أسهل؟
              </p>

              <div className="space-y-1.5">
                <label htmlFor="exit-feedback-input" className="sr-only">
                  ملاحظات العملاء
                </label>
                <textarea
                  id="exit-feedback-input"
                  rows={3}
                  maxLength={MAX_MESSAGE_LENGTH}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value)
                    if (error) setError(null)
                  }}
                  placeholder="اكتب ملاحظتك باختصار (اختياري)..."
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 resize-none"
                />
                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors"
                >
                  لاحقًا
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 btn-primary px-5 py-2 text-sm disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جارٍ الإرسال...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>إرسال</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * دعوة خفيفة داخل الصفحة للجوال بدل الاعتماد على حركة المؤشر.
 */
export const MobileInlineFeedbackPrompt: React.FC = () => {
  const router = useRouter()
  const [visible, setVisible] = useState(false)
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    if (safeGetSessionItem(MOBILE_PROMPT_STORAGE_KEY) !== "1") {
      setVisible(true)
    }
  }, [])

  const handleDismiss = () => {
    safeSetSessionItem(MOBILE_PROMPT_STORAGE_KEY, "1")
    setVisible(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = message.trim()
    if (!trimmed) {
      setError("اكتب ملاحظتك باختصار.")
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await submitPublicFeedback(trimmed, router.asPath)
      safeSetSessionItem(MOBILE_PROMPT_STORAGE_KEY, "1")
      setSubmitted(true)
      setMessage("")
    } catch {
      setError("تعذّر الإرسال الآن، حاول مرة أخرى.")
    } finally {
      setSubmitting(false)
    }
  }

  if (!visible) return null

  return (
    <section
      className="md:hidden bg-surface border-t border-line px-4 py-6"
      dir="rtl"
      aria-label="ملاحظات العملاء"
    >
      <div className="max-w-lg mx-auto rounded-2xl border border-brand-blue-border bg-brand-blue-light/50 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="w-4 h-4 text-brand-blue shrink-0" />
            <span className="text-xs font-bold text-brand-blue">ملاحظات العملاء</span>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="إخفاء"
            className="p-1 -m-1 rounded-md text-ink-muted hover:text-ink hover:bg-white/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 py-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>شكرًا لمشاركتك! وصلتنا ملاحظتك.</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <p className="text-sm font-medium text-ink leading-relaxed">
              ساعدنا نطوّر إنتربلان. شو الشي اللي كان ممكن يكون أوضح أو أسهل؟
            </p>
            <div className="flex items-center gap-2">
              <label htmlFor="mobile-feedback-input" className="sr-only">
                ملاحظات العملاء
              </label>
              <input
                id="mobile-feedback-input"
                type="text"
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="اكتب ملاحظتك باختصار..."
                className="flex-1 min-w-0 h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15"
              />
              <button
                type="submit"
                disabled={submitting}
                aria-label="إرسال الملاحظة"
                className="h-10 px-3.5 rounded-lg bg-brand-blue hover:bg-brand-blue-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>إرسال</span>
              </button>
            </div>
            {error && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  )
}
