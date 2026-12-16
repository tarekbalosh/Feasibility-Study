import React, { useState, useEffect } from "react"
import { useRouter } from "next/router"
import { X } from "lucide-react"
import { AuthCard, type AuthMode } from "@/components/auth/AuthCard"

interface LoginModalProps {
  isOpen: boolean
  onClose: () => void
  initialMode?: AuthMode
  redirectTo?: string
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  initialMode = "login",
  redirectTo,
}) => {
  const router = useRouter()
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true)
    } else {
      const timer = setTimeout(() => setIsVisible(false), 300)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen && !isVisible) return null

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose()
    }
  }

  const computedRedirectTo =
    redirectTo ??
    (router.pathname !== "/auth/login" &&
    router.pathname !== "/auth/register" &&
    router.pathname !== "/"
      ? router.asPath
      : undefined)

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 transition-all duration-300 ${
        isOpen
          ? "opacity-100 backdrop-blur-sm bg-brand-navy/45"
          : "opacity-0 pointer-events-none"
      }`}
      onClick={handleBackdropClick}
      dir="rtl"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="نافذة المصادقة"
        className={`bg-surface border border-line rounded-xl shadow-xl w-full max-w-md overflow-hidden relative transition-all duration-300 transform ${
          isOpen ? "scale-100 translate-y-0" : "scale-95 translate-y-4"
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-4 text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full p-2 transition-colors z-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          aria-label="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="p-6 sm:p-8 pt-12 sm:pt-12">
          <AuthCard
            initialMode={initialMode}
            redirectTo={computedRedirectTo}
            syncUrl={false}
            onSuccess={onClose}
          />
        </div>
      </div>
    </div>
  )
}

export default LoginModal
