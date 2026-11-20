import React, { useEffect, useRef } from "react"
import clsx from "clsx"
import { AlertTriangle, Info, X } from "lucide-react"

/**
 * ─────────────────────────────────────────────────────────────
 *  نافذة تأكيد موحّدة — للإجراءات التي تتطلب انتباه المستخدم
 * ─────────────────────────────────────────────────────────────
 */

export type ConfirmDialogVariant = "warning" | "danger" | "info"

export interface ConfirmDialogProps {
  open: boolean
  title: string
  /** نص الرسالة الأساسية */
  message: React.ReactNode
  /** نص فرعي اختياري يظهر أسفل الرسالة */
  subMessage?: React.ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** نوع التنبيه: تحذير / خطر / معلومة */
  variant?: ConfirmDialogVariant
  /** @deprecated استخدم variant بدلًا منه */
  tone?: "destructive" | "default"
  /** يحدد أي زر يأخذ النمط الأساسي والتركيز التلقائي */
  primaryAction?: "cancel" | "confirm"
  onConfirm: () => void
  onCancel: () => void
}

const VARIANT_STYLES: Record<
  ConfirmDialogVariant,
  {
    circle: string
    iconColor: string
    Icon: React.ComponentType<{ className?: string }>
  }
> = {
  warning: {
    circle:
      "bg-amber-50 ring-4 ring-amber-100/90 dark:bg-amber-500/15 dark:ring-amber-500/20",
    iconColor: "text-amber-600 dark:text-amber-400",
    Icon: AlertTriangle,
  },
  danger: {
    circle:
      "bg-red-50 ring-4 ring-red-100/90 dark:bg-red-500/15 dark:ring-red-500/20",
    iconColor: "text-red-600 dark:text-red-400",
    Icon: AlertTriangle,
  },
  info: {
    circle:
      "bg-indigo-50 ring-4 ring-indigo-100/90 dark:bg-indigo-500/15 dark:ring-indigo-500/20",
    iconColor: "text-[#5452F6] dark:text-indigo-400",
    Icon: Info,
  },
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  subMessage,
  confirmLabel,
  cancelLabel = "إلغاء",
  variant,
  tone = "destructive",
  primaryAction = "cancel",
  onConfirm,
  onCancel,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  const resolvedVariant: ConfirmDialogVariant =
    variant ?? (tone === "destructive" ? "danger" : "warning")

  const { circle, iconColor, Icon } = VARIANT_STYLES[resolvedVariant]

  // Escape يغلق عبر الخيار الآمن (onCancel)، مع حصر التركيز (Focus Trap) داخل النافذة
  useEffect(() => {
    if (!open) return
    const previousActive = document.activeElement as HTMLElement | null

    const focusTimer = setTimeout(() => {
      if (primaryAction === "confirm" && resolvedVariant !== "danger") {
        confirmRef.current?.focus()
      } else {
        cancelRef.current?.focus()
      }
    }, 20)

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        onCancel()
        return
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
        if (focusable.length === 0) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            event.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
            event.preventDefault()
            first.focus()
          }
        }
      }
    }

    window.addEventListener("keydown", onKeyDown, true)
    return () => {
      clearTimeout(focusTimer)
      window.removeEventListener("keydown", onKeyDown, true)
      previousActive?.focus?.()
    }
  }, [open, onCancel, primaryAction, resolvedVariant])

  if (!open) return null

  const isCancelPrimary = primaryAction === "cancel"

  const focusRingClass =
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5452F6] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900"

  const cancelButton = (
    <button
      ref={cancelRef}
      type="button"
      onClick={onCancel}
      className={clsx(
        "w-full min-h-[44px] inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-bold transition-all duration-150 active:scale-[0.98]",
        focusRingClass,
        isCancelPrimary
          ? "sm:flex-[1.3] bg-[#5452F6] hover:bg-[#4338CA] text-white shadow-md shadow-indigo-500/20"
          : "sm:flex-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/70 text-slate-700 dark:text-slate-200"
      )}
    >
      {cancelLabel}
    </button>
  )

  const confirmButton = (
    <button
      ref={confirmRef}
      type="button"
      onClick={onConfirm}
      className={clsx(
        "w-full min-h-[44px] inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-bold transition-all duration-150 active:scale-[0.98]",
        focusRingClass,
        resolvedVariant === "danger" && !isCancelPrimary
          ? "sm:flex-[1.3] bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-500/20"
          : resolvedVariant === "danger"
          ? "sm:flex-1 border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400"
          : !isCancelPrimary
          ? "sm:flex-[1.3] bg-[#5452F6] hover:bg-[#4338CA] text-white shadow-md shadow-indigo-500/20"
          : "sm:flex-1 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200"
      )}
    >
      {confirmLabel}
    </button>
  )

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 print:hidden"
      dir="rtl"
    >
      {/* خلفية معتمة بتمويه خفيف */}
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-[4px] animate-in fade-in duration-200 motion-reduce:animate-none"
        onClick={onCancel}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="relative w-[92%] max-w-[460px] rounded-[20px] bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22),0_4px_16px_-4px_rgba(15,23,42,0.08)] animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none"
      >
        {/* زر الإغلاق في الزاوية العلوية اليسرى (RTL) */}
        <button
          type="button"
          onClick={onCancel}
          aria-label="إغلاق"
          className={clsx(
            "absolute top-4 left-4 w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors duration-150",
            focusRingClass
          )}
        >
          <X className="w-4 h-4" />
        </button>

        {/* محتوى عمودي متمركز */}
        <div className="flex flex-col items-center text-center pt-1">
          {/* الأيقونة داخل دائرة 56px */}
          <div
            className={clsx(
              "w-14 h-14 rounded-full flex items-center justify-center mb-4 animate-[pulse_1.8s_ease-in-out_1] motion-reduce:animate-none",
              circle
            )}
          >
            <Icon className={clsx("w-7 h-7", iconColor)} />
          </div>

          <h2
            id="confirm-dialog-title"
            className="text-[19px] font-extrabold text-slate-900 dark:text-slate-100 leading-snug mb-2"
          >
            {title}
          </h2>

          <div
            id="confirm-dialog-desc"
            className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-[380px]"
          >
            {message}
          </div>

          {subMessage && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              {subMessage}
            </p>
          )}
        </div>

        {/* الأزرار ضمن نفس الخلفية: الأساسي أولًا (يمين في RTL / أعلى في الجوال) */}
        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {isCancelPrimary ? (
            <>
              {cancelButton}
              {confirmButton}
            </>
          ) : (
            <>
              {confirmButton}
              {cancelButton}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog
