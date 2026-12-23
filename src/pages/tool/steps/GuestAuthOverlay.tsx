import React, { useEffect } from "react"
import { X } from "lucide-react"
import { AuthCard } from "@/components/auth/AuthCard"

interface GuestAuthOverlayProps {
  onClose?: () => void
}

/**
 * نافذة المصادقة أثناء دراسة الجدوى — تستخدم AuthCard (التحقق برمز OTP)
 * مع stayInPlace=true ليبقى المستخدم في نفس الخطوة دون إعادة توجيه أو فقدان بيانات دراسته.
 */
export default function GuestAuthOverlay({ onClose }: GuestAuthOverlayProps = {}) {
  useEffect(() => {
    if (!onClose) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px]"
      onClick={(event) => {
        if (onClose && event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="سجّل دخولك لحفظ دراستك"
        className="relative max-h-[88vh] w-full max-w-[420px] overflow-y-auto rounded-2xl bg-white border border-slate-200/90 p-5 pt-11 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] animate-in fade-in zoom-in-95 duration-150"
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="absolute left-4 top-4 rounded-full bg-slate-100 p-2 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <p className="mb-5 rounded-lg border border-indigo-100 bg-indigo-50/70 px-3.5 py-2.5 text-center text-xs leading-relaxed text-indigo-800">
          بيانات دراستك محفوظة — بعد إدخال رمز التحقق ستبقى في مكانك مباشرةً دون فقدان أي بيانات.
        </p>

        <AuthCard
          initialMode="login"
          syncUrl={false}
          stayInPlace
          onSuccess={onClose}
        />
      </div>
    </div>
  )
}
