import React, { useCallback, useEffect, useId, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/router"
import clsx from "clsx"
import { AlertCircle, Loader2, Send } from "lucide-react"
import { Input } from "@/components/ui/Input"
import { useAuth } from "@/context/AuthContext"

export type AuthMode = "login" | "signup"

export interface AuthCardProps {
  /** التبويب المبدئي عند فتح البطاقة (الافتراضي: login ما لم يحدِّد الرابط غير ذلك) */
  initialMode?: AuthMode
  /** الوجهة بعد نجاح الدخول أو إنشاء الحساب */
  redirectTo?: string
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * بطاقة المصادقة الموحّدة (AuthCard) — قابلة لإعادة الاستخدام في صفحة المصادقة
 * وفي أي نافذة منبثقة تطلب تسجيل الدخول أو إنشاء حساب جديد.
 */
export const AuthCard: React.FC<AuthCardProps> = ({
  initialMode = "login",
  redirectTo,
  syncUrl = true,
  onSuccess,
  isJoiningWorkspace = false,
  onModeChange,
  className = "",
}) => {
  const router = useRouter()
  const { instantAccess } = useAuth()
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
  const [notRegisteredAlert, setNotRegisteredAlert] = useState(false)
  const [alreadyRegisteredAlert, setAlreadyRegisteredAlert] = useState(false)
  const [isBusy, setIsBusy] = useState(false)

  // مراجع عناصر التحكم للتركيز ولوحة المفاتيح
  const loginTabRef = useRef<HTMLButtonElement>(null)
  const signupTabRef = useRef<HTMLButtonElement>(null)
  const loginEmailInputRef = useRef<HTMLInputElement>(null)
  const signupNameInputRef = useRef<HTMLInputElement>(null)
  const isInitialMount = useRef(true)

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
      setNotRegisteredAlert(false)
      setAlreadyRegisteredAlert(false)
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
      setNotRegisteredAlert(false)
      setAlreadyRegisteredAlert(false)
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

  useEffect(() => {
    isInitialMount.current = false
  }, [])

  // التنقل بين التبويبين بأسهم لوحة المفاتيح (مع مراعاة RTL) و Home/End
  const handleTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      const { key } = event
      // في RTL: التبويب الأول (يمين) هو "تسجيل الدخول"، والثاني (يسار) هو "إنشاء حساب جديد"
      if (key === "ArrowLeft" || key === "ArrowRight") {
        event.preventDefault()
        const nextMode: AuthMode = mode === "login" ? "signup" : "login"
        switchMode(nextMode, false)
        if (nextMode === "login") {
          loginTabRef.current?.focus()
        } else {
          signupTabRef.current?.focus()
        }
      } else if (key === "Home") {
        event.preventDefault()
        if (mode !== "login") switchMode("login", false)
        loginTabRef.current?.focus()
      } else if (key === "End") {
        event.preventDefault()
        if (mode !== "signup") switchMode("signup", false)
        signupTabRef.current?.focus()
      }
    },
    [mode, switchMode]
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

  // ── إرسال نموذج تسجيل الدخول ───────────────────────────────
  const handleLoginSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (isBusy) return

      setApiError(null)
      setNotRegisteredAlert(false)
      setAlreadyRegisteredAlert(false)

      const emailErr = validateEmailField(email)
      if (emailErr) {
        setFieldErrors({ email: emailErr })
        loginEmailInputRef.current?.focus()
        return
      }

      setFieldErrors({})
      setIsBusy(true)

      try {
        const result = await instantAccess(email.trim(), undefined, redirectTo, {
          mode: "login",
        })

        if (result.notRegistered || result.needsName) {
          setNotRegisteredAlert(true)
          return
        }

        onSuccess?.()
      } catch (err: any) {
        setApiError(extractErrorMessage(err, "تعذّر تسجيل الدخول. يرجى المحاولة مرة أخرى."))
      } finally {
        setIsBusy(false)
      }
    },
    [isBusy, email, validateEmailField, instantAccess, redirectTo, onSuccess]
  )

  // ── إرسال نموذج إنشاء حساب جديد ───────────────────────────
  const handleSignupSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (isBusy) return

      setApiError(null)
      setNotRegisteredAlert(false)
      setAlreadyRegisteredAlert(false)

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
      setIsBusy(true)

      try {
        const result = await instantAccess(
          email.trim(),
          fullName.trim(),
          redirectTo,
          {
            mode: "signup",
            companyName: companyName.trim() || undefined,
          }
        )

        if (result.alreadyRegistered) {
          setAlreadyRegisteredAlert(true)
          return
        }

        onSuccess?.()
      } catch (err: any) {
        setApiError(extractErrorMessage(err, "تعذّر إنشاء الحساب. يرجى المحاولة مرة أخرى."))
      } finally {
        setIsBusy(false)
      }
    },
    [
      isBusy,
      fullName,
      email,
      companyName,
      agreedToTerms,
      validateFullNameField,
      validateEmailField,
      instantAccess,
      redirectTo,
      onSuccess,
    ]
  )

  const loginTabId = `${baseId}-tab-login`
  const signupTabId = `${baseId}-tab-signup`
  const loginPanelId = `${baseId}-panel-login`
  const signupPanelId = `${baseId}-panel-signup`
  const termsCheckboxId = `${baseId}-terms-checkbox`

  const headingTitle =
    mode === "login"
      ? isJoiningWorkspace
        ? "انضم إلى مساحة العمل"
        : "مرحبًا بعودتك"
      : "إنشاء حسابك"

  const headingSubtitle =
    mode === "login"
      ? isJoiningWorkspace
        ? "أدخل بريدك المدعو، وستدخل مباشرةً"
        : "سجّل دخولك إلى حسابك الحالي."
      : "أدخل بياناتك لتبدأ."

  return (
    <div
      dir="rtl"
      className={clsx(
        "w-full max-w-md mx-auto font-cairo [font-variant-numeric:lining-nums]",
        className
      )}
    >
      {/* 1) شريط التبويبات (Segmented Control) بعرض كامل البطاقة */}
      <div
        role="tablist"
        aria-label="خيارات المصادقة"
        className="relative grid grid-cols-2 rounded-xl bg-slate-100 p-1.5 border border-slate-200/80 mb-7 select-none"
      >
        {/* مؤشر الانتقال المتحرك (Sliding Indicator) مع احترام prefers-reduced-motion */}
        <span
          aria-hidden="true"
          className={clsx(
            "pointer-events-none absolute top-1.5 bottom-1.5 w-[calc(50%-0.375rem)] rounded-lg bg-white shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none",
            mode === "login" ? "right-1.5 translate-x-0" : "right-1.5 -translate-x-full"
          )}
        />

        {/* التبويب الأول (يمين في RTL): تسجيل الدخول */}
        <button
          ref={loginTabRef}
          id={loginTabId}
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          aria-controls={loginPanelId}
          tabIndex={mode === "login" ? 0 : -1}
          onClick={() => switchMode("login")}
          onKeyDown={handleTabKeyDown}
          className={clsx(
            "relative z-10 flex items-center justify-center rounded-lg py-2.5 px-4 text-sm transition-colors duration-150 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1",
            mode === "login"
              ? "font-bold text-indigo-600"
              : "font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
          )}
        >
          تسجيل الدخول
        </button>

        {/* التبويب الثاني (يسار في RTL): إنشاء حساب جديد */}
        <button
          ref={signupTabRef}
          id={signupTabId}
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          aria-controls={signupPanelId}
          tabIndex={mode === "signup" ? 0 : -1}
          onClick={() => switchMode("signup")}
          onKeyDown={handleTabKeyDown}
          className={clsx(
            "relative z-10 flex items-center justify-center rounded-lg py-2.5 px-4 text-sm transition-colors duration-150 motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1",
            mode === "signup"
              ? "font-bold text-indigo-600"
              : "font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
          )}
        >
          إنشاء حساب جديد
        </button>
      </div>

      {/* العنوان والنص الفرعي */}
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-bold text-slate-900">{headingTitle}</h1>
        <p className="mt-2 text-sm text-slate-500">{headingSubtitle}</p>
      </div>

      {/* حاوية التبويبات بارتفاع ثابت/أدنى لمنع قفز التخطيط عند التبديل */}
      <div className="min-h-[430px] flex flex-col justify-between transition-all duration-200 motion-reduce:transition-none">
        {/* 2) تبويب "تسجيل الدخول" */}
        {mode === "login" ? (
          <div
            id={loginPanelId}
            role="tabpanel"
            aria-labelledby={loginTabId}
            className="flex flex-col flex-1 justify-between"
          >
            <form
              className="space-y-5"
              noValidate
              onSubmit={handleLoginSubmit}
            >
              {/* رسالة عدم وجود حساب بهذا البريد */}
              {notRegisteredAlert && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <div className="leading-relaxed">
                    <span>لا يوجد حساب بهذا البريد. هل تريد </span>
                    <button
                      type="button"
                      onClick={() => switchMode("signup")}
                      className="font-bold text-indigo-600 underline hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      إنشاء حساب جديد؟
                    </button>
                  </div>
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
                  if (notRegisteredAlert) setNotRegisteredAlert(false)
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
                    <span>جارٍ الدخول...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>دخول</span>
                  </>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed text-slate-500">
                بلا كلمة مرور وبلا رمز تحقق — أدخل بريدك وستدخل مباشرةً.
              </p>
            </form>

            {/* سطر الموافقة على الشروط والخصوصية في تبويب الدخول كما هو */}
            <div className="mt-8 space-y-3 border-t border-slate-200 pt-6 text-center text-sm">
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
          /* 3) تبويب "إنشاء حساب جديد" */
          <div
            id={signupPanelId}
            role="tabpanel"
            aria-labelledby={signupTabId}
            className="flex flex-col flex-1"
          >
            <form
              className="space-y-4"
              noValidate
              onSubmit={handleSignupSubmit}
            >
              {/* رسالة أن البريد مسجل مسبقاً */}
              {alreadyRegisteredAlert && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <div className="leading-relaxed">
                    <span>هذا البريد مسجل لدينا بالفعل. </span>
                    <button
                      type="button"
                      onClick={() => switchMode("login")}
                      className="font-bold text-indigo-600 underline hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
                    >
                      سجّل دخولك
                    </button>
                  </div>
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
                  if (alreadyRegisteredAlert) setAlreadyRegisteredAlert(false)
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
                    <span>جارٍ إنشاء الحساب...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>إنشاء الحساب</span>
                  </>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed text-slate-500">
                بلا كلمة مرور وبلا رمز تحقق — أدخل بريدك وستدخل مباشرةً.
              </p>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}

export default AuthCard
