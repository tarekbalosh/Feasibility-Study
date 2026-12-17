import React, { useCallback, useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/router"
import clsx from "clsx"
import { AlertCircle, Info, Loader2, Send } from "lucide-react"
import { Input } from "@/components/ui/Input"
import { OtpInput } from "@/components/auth/OtpInput"
import { useAuth } from "@/context/AuthContext"

export type AuthMode = "login" | "signup"

export interface AuthCardProps {
  /** التبويب المبدئي عند فتح البطاقة (الافتراضي: login ما لم يحدِّد الرابط غير ذلك) */
  initialMode?: AuthMode
  /** الوجهة بعد نجاح الدخول أو إنشاء الحساب */
  redirectTo?: string
  /** عند true: لا يُعاد توجيه الصفحة بعد نجاح الدخول (يُبقي المستخدم في مكانه وحالته محفوظة) */
  stayInPlace?: boolean
  /** هل يجب مزامنة التبويب مع رابط المتصفح (?mode=login / ?mode=signup) */
  syncUrl?: boolean
  /** استدعاء اختياري بعد إتمام الدخول أو التسجيل بنجاح (لإغلاق النافذة المنبثقة مثلاً) */
  onSuccess?: () => void
  /** تخصيص العنوان الفرعي الاختياري لحالة الانضمام إلى مساحة عمل بدعوة */
  isJoiningWorkspace?: boolean
  /** إشعار بتغيّر التبويب النشط (لتحديث عنوان الصفحة مثلاً) */
  onModeChange?: (mode: AuthMode) => void
  className?: string
}

/** استخراج رسالة الخطأ العربية من استجابة الخادم */
const extractErrorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.error?.message ||
  err?.response?.data?.message ||
  fallback

/** استخراج الثواني المتبقية قبل السماح بإعادة الإرسال من خطأ الخادم */
const extractRetryAfter = (err: any): number | null => {
  const value = err?.response?.data?.error?.retryAfter
  return typeof value === "number" && value > 0 ? Math.ceil(value) : null
}

const RESEND_SECONDS = 60

type OtpPayload = {
  mode: AuthMode
  name?: string
  companyName?: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * بطاقة المصادقة الموحّدة (AuthCard) — قابلة لإعادة الاستخدام في صفحة المصادقة
 * وفي أي نافذة منبثقة تطلب تسجيل الدخول أو إنشاء حساب جديد.
 */
export const AuthCard: React.FC<AuthCardProps> = ({
  initialMode = "login",
  redirectTo,
  stayInPlace = false,
  syncUrl = true,
  onSuccess,
  isJoiningWorkspace = false,
  onModeChange,
  className = "",
}) => {
  const router = useRouter()
  const { requestOtp, verifyOtp } = useAuth()
  const baseId = useId()

  const [mode, setMode] = useState<AuthMode>(initialMode)

  // الحقول المشتركة والخاصة بكل تبويب
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState("")
  const [companyName, setCompanyName] = useState("")
  const [agreedToTerms, setAgreedToTerms] = useState(false)

  // أخطاء التحقق الميداني وأخطاء الخادم
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string
    fullName?: string
    companyName?: string
    terms?: string
  }>({})
  const [apiError, setApiError] = useState<string | null>(null)
  const [infoNotice, setInfoNotice] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  // خطوة إدخال الرمز
  const [step, setStep] = useState<"form" | "otp">("form")
  const [otpPayload, setOtpPayload] = useState<OtpPayload>({ mode: initialMode })
  const [otpNotice, setOtpNotice] = useState("إذا كان البريد مسجلًا فسيصلك رمز")
  const [code, setCode] = useState("")
  const [otpError, setOtpError] = useState<string | null>(null)
  const [otpKey, setOtpKey] = useState(0)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  // أقفال متزامنة تمنع الضغط المزدوج قبل أن تتحدث الحالة
  const sendLock = useRef(false)
  const verifyLock = useRef(false)

  // مراجع عناصر التحكم للتركيز
  const loginEmailInputRef = useRef<HTMLInputElement>(null)
  const signupNameInputRef = useRef<HTMLInputElement>(null)

  // قراءة الوضع من الرابط (?mode=signup أو #signup) عند التحميل والتنقل بزر الرجوع
  const resolveModeFromLocation = useCallback((): AuthMode | null => {
    if (typeof window === "undefined") return null
    const params = new URLSearchParams(window.location.search)
    const queryMode = params.get("mode")?.toLowerCase()
    const hash = window.location.hash.replace("#", "").toLowerCase()

    if (queryMode === "signup" || queryMode === "register" || hash === "signup" || hash === "register") {
      return "signup"
    }
    if (queryMode === "login" || queryMode === "signin" || hash === "login" || hash === "signin") {
      return "login"
    }
    return null
  }, [])

  // تحديث الرابط دون إعادة تحميل الصفحة (?mode=login / ?mode=signup)
  const updateUrlMode = useCallback(
    (nextMode: AuthMode, replace = false) => {
      if (!syncUrl || typeof window === "undefined") return
      const url = new URL(window.location.href)
      url.searchParams.set("mode", nextMode)
      if (url.hash === "#signup" || url.hash === "#login" || url.hash === "#register") {
        url.hash = ""
      }
      const nextUrl = `${url.pathname}${url.search}${url.hash}`
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
      if (nextUrl === currentUrl) return

      if (replace) {
        window.history.replaceState({ ...window.history.state, authMode: nextMode }, "", nextUrl)
      } else {
        window.history.pushState({ ...window.history.state, authMode: nextMode }, "", nextUrl)
      }
    },
    [syncUrl]
  )

  // مزامنة الحالة عند تحميل الصفحة ومع زر الرجوع/التقدم في المتصفح
  useEffect(() => {
    if (!syncUrl || typeof window === "undefined") return

    const detected = resolveModeFromLocation()
    const effectiveMode = detected ?? initialMode
    setMode(effectiveMode)
    onModeChange?.(effectiveMode)
    updateUrlMode(effectiveMode, true)

    const handlePopState = () => {
      const modeFromUrl = resolveModeFromLocation() ?? "login"
      setMode(modeFromUrl)
      onModeChange?.(modeFromUrl)
      setFieldErrors({})
      setApiError(null)
    }

    window.addEventListener("popstate", handlePopState)
    window.addEventListener("hashchange", handlePopState)
    return () => {
      window.removeEventListener("popstate", handlePopState)
      window.removeEventListener("hashchange", handlePopState)
    }
  }, [syncUrl, initialMode, resolveModeFromLocation, updateUrlMode, onModeChange])

  // استجابة لتغييرات router.query.mode في Next.js
  useEffect(() => {
    if (!syncUrl || !router.isReady) return
    const qMode = Array.isArray(router.query.mode) ? router.query.mode[0] : router.query.mode
    if (qMode === "signup" || qMode === "login") {
      setMode((prev) => {
        if (prev !== qMode) {
          onModeChange?.(qMode)
          return qMode
        }
        return prev
      })
    }
  }, [router.isReady, router.query.mode, syncUrl, onModeChange])

  // تبديل التبويب مع الاحتفاظ بالبريد ومسح الأخطاء ونقل التركيز لأول حقل
  const switchMode = useCallback(
    (nextMode: AuthMode, focusFirstInput = true) => {
      setMode(nextMode)
      onModeChange?.(nextMode)
      setFieldErrors({})
      setApiError(null)
      setInfoNotice(null)
      updateUrlMode(nextMode, false)

      if (focusFirstInput) {
        requestAnimationFrame(() => {
          if (nextMode === "login") {
            loginEmailInputRef.current?.focus()
          } else {
            signupNameInputRef.current?.focus()
          }
        })
      }
    },
    [onModeChange, updateUrlMode]
  )

  // ── دوال التحقق من الحقول ───────────────────────────────────
  const validateEmailField = useCallback((value: string): string | undefined => {
    const trimmed = value.trim()
    if (!trimmed) {
      return "البريد الإلكتروني مطلوب."
    }
    if (!EMAIL_REGEX.test(trimmed)) {
      return "يرجى إدخال بريد إلكتروني بصيغة صحيحة (مثال: name@company.com)."
    }
    return undefined
  }, [])

  const validateFullNameField = useCallback((value: string): string | undefined => {
    const trimmed = value.trim()
    if (!trimmed) {
      return "الاسم الكامل مطلوب."
    }
    if (trimmed.length < 2) {
      return "يرجى إدخال الاسم الكامل (حرفان على الأقل)."
    }
    return undefined
  }, [])

  const handleEmailBlur = useCallback(() => {
    const err = validateEmailField(email)
    setFieldErrors((prev) => ({ ...prev, email: err }))
  }, [email, validateEmailField])

  const handleFullNameBlur = useCallback(() => {
    if (mode !== "signup") return
    const err = validateFullNameField(fullName)
    setFieldErrors((prev) => ({ ...prev, fullName: err }))
  }, [mode, fullName, validateFullNameField])

  // ── عدّاد إعادة الإرسال ──────────────────────────────────────
  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  // ── طلب رمز التحقق (للدخول والتسجيل) ───────────────────────
  const sendCode = useCallback(
    async (payload: OtpPayload, isResend = false) => {
      if (sendLock.current) return
      sendLock.current = true
      setApiError(null)
      setInfoNotice(null)
      setOtpError(null)
      if (isResend) setIsResending(true)
      else setIsBusy(true)

      try {
        const result = await requestOtp(email.trim(), payload)
        setOtpPayload(payload)
        setOtpNotice(result.message || "إذا كان البريد مسجلًا فسيصلك رمز")
        setCode("")
        setOtpKey((value) => value + 1)
        setResendIn(result.retryAfter || RESEND_SECONDS)
        setStep("otp")
      } catch (err: any) {
        const errorCode = err?.response?.data?.error?.code
        if (errorCode === "ACCOUNT_NOT_FOUND") {
          const notice = extractErrorMessage(
            err,
            "هذا البريد الإلكتروني غير مسجّل لدينا. أكمل بياناتك لإنشاء حساب جديد."
          )
          switchMode("signup", true)
          setInfoNotice(notice)
          return
        }
        const retryAfter = extractRetryAfter(err)
        if (retryAfter && errorCode === "OTP_COOLDOWN") {
          // طُلب رمز قبل قليل: ننتقل لشاشة الإدخال ونكمل العدّ
          setOtpPayload(payload)
          setOtpNotice("إذا كان البريد مسجلًا فسيصلك رمز")
          setResendIn(retryAfter)
          setStep("otp")
        }
        const message = extractErrorMessage(err, "تعذّر إرسال رمز التحقق. حاول مجدداً بعد قليل.")
        if (isResend || retryAfter) setOtpError(message)
        else setApiError(message)
      } finally {
        sendLock.current = false
        setIsBusy(false)
        setIsResending(false)
      }
    },
    [email, requestOtp, switchMode]
  )

  // ── إرسال نموذج تسجيل الدخول ───────────────────────────────
  const handleLoginSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (isBusy) return

      const emailErr = validateEmailField(email)
      if (emailErr) {
        setFieldErrors({ email: emailErr })
        loginEmailInputRef.current?.focus()
        return
      }

      setFieldErrors({})
      await sendCode({ mode: "login" })
    },
    [isBusy, email, validateEmailField, sendCode]
  )

  // ── إرسال نموذج إنشاء حساب جديد ───────────────────────────
  const handleSignupSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (isBusy) return

      const fullNameErr = validateFullNameField(fullName)
      const emailErr = validateEmailField(email)
      const termsErr = !agreedToTerms
        ? "يجب الموافقة على شروط الخدمة وسياسة الخصوصية للمتابعة."
        : undefined

      if (fullNameErr || emailErr || termsErr) {
        setFieldErrors({
          fullName: fullNameErr,
          email: emailErr,
          terms: termsErr,
        })
        if (fullNameErr) {
          signupNameInputRef.current?.focus()
        }
        return
      }

      setFieldErrors({})
      await sendCode({
        mode: "signup",
        name: fullName.trim(),
        companyName: companyName.trim() || undefined,
      })
    },
    [isBusy, fullName, email, companyName, agreedToTerms, validateFullNameField, validateEmailField, sendCode]
  )

  // ── التحقق من الرمز ──────────────────────────────────────────
  const handleVerify = useCallback(
    async (value: string) => {
      if (verifyLock.current || value.length !== 6) return
      verifyLock.current = true
      setIsVerifying(true)
      setOtpError(null)

      try {
        await verifyOtp(email.trim(), value, redirectTo, { stayInPlace })
        onSuccess?.()
      } catch (err: any) {
        setOtpError(extractErrorMessage(err, "تعذّر التحقق من الرمز. حاول مرة أخرى."))
        setCode("")
        setOtpKey((k) => k + 1) // إعادة تركيب الحقل لإرجاع التركيز لأول خانة
      } finally {
        verifyLock.current = false
        setIsVerifying(false)
      }
    },
    [email, redirectTo, stayInPlace, verifyOtp, onSuccess]
  )

  const handleChangeEmail = useCallback(() => {
    setStep("form")
    setCode("")
    setOtpError(null)
    setApiError(null)
    setOtpKey((k) => k + 1)
  }, [])

  const loginPanelId = `${baseId}-panel-login`
  const signupPanelId = `${baseId}-panel-signup`
  const termsCheckboxId = `${baseId}-terms-checkbox`

  const headingTitle =
    step === "otp"
      ? "أدخل رمز التحقق"
      : mode === "login"
      ? isJoiningWorkspace
        ? "انضم إلى مساحة العمل"
        : "تسجيل الدخول"
      : "إنشاء حساب"

  const headingSubtitle =
    step === "otp"
      ? otpNotice
      : mode === "login"
      ? isJoiningWorkspace
        ? "أدخل بريدك المدعو وسنرسل إليك رمز تحقق"
        : "مرحبًا بعودتك — سجّل دخولك إلى حسابك الحالي."
      : "أدخل بياناتك لإنشاء حسابك الجديد."

  return (
    <div
      dir="rtl"
      className={clsx(
        "w-full max-w-md mx-auto font-sans [font-variant-numeric:lining-nums]",
        className
      )}
    >
      {/* العنوان والنص الفرعي */}
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-bold text-slate-900">{headingTitle}</h1>
        <p className="mt-2 text-sm text-slate-500">{headingSubtitle}</p>
      </div>

      {step === "otp" ? (
        <div className="flex flex-col space-y-5" aria-live="polite">
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-center">
            <span dir="ltr" className="break-all text-sm font-semibold text-slate-900">
              {email.trim()}
            </span>
            <button
              type="button"
              onClick={handleChangeEmail}
              disabled={isVerifying}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded disabled:opacity-60"
            >
              تغيير البريد
            </button>
          </div>

          {otpError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{otpError}</span>
            </div>
          )}

          <OtpInput
            key={otpKey}
            value={code}
            onChange={setCode}
            onComplete={handleVerify}
            disabled={isVerifying}
            hasError={Boolean(otpError)}
          />

          <button
            type="button"
            onClick={() => handleVerify(code)}
            disabled={isVerifying || code.length !== 6}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isVerifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>جارٍ التحقق...</span>
              </>
            ) : (
              <span>تأكيد الرمز</span>
            )}
          </button>

          <div className="text-center text-sm text-slate-600">
            <button
              type="button"
              onClick={() => sendCode(otpPayload, true)}
              disabled={resendIn > 0 || isResending || isVerifying}
              className="inline-flex items-center gap-2 font-bold text-indigo-600 hover:text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
            >
              {isResending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {resendIn > 0 ? `إعادة إرسال الرمز بعد ${resendIn} ثانية` : "إعادة إرسال الرمز"}
              </span>
            </button>
          </div>
        </div>
      ) : (
      <div className="flex flex-col transition-all duration-200 motion-reduce:transition-none">
        {/* 1) نموذج "تسجيل الدخول" */}
        {mode === "login" ? (
          <div id={loginPanelId} className="flex flex-col">
            <form
              className="space-y-5"
              noValidate
              onSubmit={handleLoginSubmit}
            >
              {/* تنبيه عند التحويل التلقائي من تسجيل الدخول لبريد غير مسجّل */}
              {infoNotice && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800"
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                  <span>{infoNotice}</span>
                </div>
              )}

              {/* أخطاء الخادم العامة */}
              {apiError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{apiError}</span>
                </div>
              )}

              <Input
                ref={loginEmailInputRef}
                id={`${baseId}-login-email`}
                label="البريد الإلكتروني"
                type="email"
                inputMode="email"
                dir="ltr"
                className="text-left"
                placeholder="name@company.com"
                autoComplete="email"
                required
                value={email}
                error={fieldErrors.email}
                onBlur={handleEmailBlur}
                onChange={(event) => {
                  setEmail(event.target.value)
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }))
                  }
                }}
              />

              <button
                type="submit"
                disabled={isBusy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>جارٍ الإرسال...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>إرسال رمز التحقق</span>
                  </>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed text-slate-500">
                بلا كلمة مرور، سنرسل رمز تحقق إلى بريدك
              </p>

              {/* رابط الانتقال إلى إنشاء حساب */}
              <p className="text-center text-sm text-slate-600 pt-1">
                ليس لديك حساب؟{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-bold text-indigo-600 hover:text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                >
                  إنشاء حساب
                </button>
              </p>
            </form>

            {/* سطر الموافقة على الشروط والخصوصية */}
            <div className="mt-6 space-y-3 border-t border-slate-200 pt-5 text-center text-sm">
              <p className="text-xs leading-relaxed text-slate-400">
                بمتابعتك فإنك توافق على{" "}
                <Link
                  href="/terms"
                  className="text-slate-500 underline hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                >
                  شروط الخدمة
                </Link>{" "}
                و{" "}
                <Link
                  href="/privacy"
                  className="text-slate-500 underline hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                >
                  سياسة الخصوصية
                </Link>
                .
              </p>
            </div>
          </div>
        ) : (
          /* 2) نموذج "إنشاء حساب" */
          <div id={signupPanelId} className="flex flex-col">
            <form
              className="space-y-4"
              noValidate
              onSubmit={handleSignupSubmit}
            >
              {/* تنبيه عند التحويل التلقائي من تسجيل الدخول لبريد غير مسجّل */}
              {infoNotice && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800"
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
                  <span>{infoNotice}</span>
                </div>
              )}

              {/* أخطاء الخادم العامة */}
              {apiError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{apiError}</span>
                </div>
              )}

              {/* الاسم الكامل (إلزامي) */}
              <Input
                ref={signupNameInputRef}
                id={`${baseId}-signup-name`}
                label="الاسم الكامل"
                type="text"
                placeholder="مثال: محمد الحربي"
                autoComplete="name"
                maxLength={100}
                required
                value={fullName}
                error={fieldErrors.fullName}
                onBlur={handleFullNameBlur}
                onChange={(event) => {
                  setFullName(event.target.value)
                  if (fieldErrors.fullName) {
                    setFieldErrors((prev) => ({ ...prev, fullName: undefined }))
                  }
                }}
              />

              {/* البريد الإلكتروني (إلزامي) */}
              <Input
                id={`${baseId}-signup-email`}
                label="البريد الإلكتروني"
                type="email"
                inputMode="email"
                dir="ltr"
                className="text-left"
                placeholder="name@company.com"
                autoComplete="email"
                required
                value={email}
                error={fieldErrors.email}
                onBlur={handleEmailBlur}
                onChange={(event) => {
                  setEmail(event.target.value)
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }))
                  }
                }}
              />

              {/* اسم الشركة / المؤسسة (اختياري) */}
              <Input
                id={`${baseId}-signup-company`}
                label="اسم الشركة / المؤسسة (اختياري)"
                type="text"
                placeholder="مثال: شركة الحربي للتقنية"
                autoComplete="organization"
                maxLength={100}
                value={companyName}
                error={fieldErrors.companyName}
                onChange={(event) => {
                  setCompanyName(event.target.value)
                  if (fieldErrors.companyName) {
                    setFieldErrors((prev) => ({ ...prev, companyName: undefined }))
                  }
                }}
              />

              {/* مربع موافقة إلزامي على الشروط والخصوصية */}
              <div className="pt-1">
                <label
                  htmlFor={termsCheckboxId}
                  className="flex items-start gap-2.5 cursor-pointer select-none text-xs leading-relaxed text-slate-600"
                >
                  <input
                    id={termsCheckboxId}
                    type="checkbox"
                    checked={agreedToTerms}
                    onChange={(event) => {
                      setAgreedToTerms(event.target.checked)
                      if (fieldErrors.terms) {
                        setFieldErrors((prev) => ({ ...prev, terms: undefined }))
                      }
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-2 focus:ring-indigo-500 focus:ring-offset-1 cursor-pointer"
                  />
                  <span>
                    أوافق على{" "}
                    <Link
                      href="/terms"
                      className="font-medium text-indigo-600 underline hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      شروط الخدمة
                    </Link>{" "}
                    و{" "}
                    <Link
                      href="/privacy"
                      className="font-medium text-indigo-600 underline hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      سياسة الخصوصية
                    </Link>
                  </span>
                </label>
                {fieldErrors.terms && (
                  <span
                    role="alert"
                    className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600 font-medium"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
                    <span>{fieldErrors.terms}</span>
                  </span>
                )}
              </div>

              {/* زر إنشاء الحساب — يعطّل حتى يُحدَّد مربع الموافقة أو أثناء الإرسال */}
              <button
                type="submit"
                disabled={isBusy || !agreedToTerms}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>جارٍ الإرسال...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>إرسال رمز التحقق</span>
                  </>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed text-slate-500">
                بلا كلمة مرور، سنرسل رمز تحقق إلى بريدك
              </p>

              {/* رابط العودة إلى تسجيل الدخول */}
              <p className="text-center text-sm text-slate-600 pt-1">
                لديك حساب بالفعل؟{" "}
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className="font-bold text-indigo-600 hover:text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                >
                  تسجيل الدخول
                </button>
              </p>
            </form>
          </div>
        )}
      </div>
      )}
    </div>
  )
}

export default AuthCard
