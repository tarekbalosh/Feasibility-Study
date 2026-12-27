import React, { createContext, useContext, useState, useEffect, useCallback } from "react"
import { useRouter } from "next/router"
import apiClient from "@/lib/axios"
import { identifyClarityUser, setClarityTag, onClarityReady } from "@/lib/clarity"

// ——— Types ———
export interface User {
  id: string
  name: string
  email: string
  avatarUrl?: string
  plan?: "free" | "pro" | "enterprise"
  createdAt?: string
}

interface AuthState {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
}

export interface RequestOtpOptions {
  mode?: "login" | "signup"
  name?: string
  companyName?: string
}

export interface RequestOtpResult {
  /** الرسالة الموحّدة من الخادم (لا تكشف إن كان البريد مسجلاً) */
  message: string
  /** الثواني قبل السماح بإعادة الإرسال */
  retryAfter: number
}

export interface VerifyOtpOptions {
  /** عند true: يُفعّل الجلسة في مكانه دون إعادة توجيه (للحفاظ على حالة الشاشة الحالية كمسودة الدراسة) */
  stayInPlace?: boolean
}

interface AuthContextType extends AuthState {
  /** يطلب رمز تحقق (OTP) يُرسل إلى البريد — لا تُنشأ جلسة في هذه الخطوة */
  requestOtp: (email: string, options?: RequestOtpOptions) => Promise<RequestOtpResult>
  /** يتحقق من الرمز؛ عند صحته فقط تُنشأ الجلسة */
  verifyOtp: (
    email: string,
    code: string,
    redirectUrl?: string,
    options?: VerifyOtpOptions
  ) => Promise<void>
  logout: () => void
  updateUser: (data: Partial<User>) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// ——— Provider ———
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter()
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: true,
  })

  // تحميل بيانات المستخدم من localStorage عند التهيئة ومزامنة التبويبات
  useEffect(() => {
    const loadAuthFromStorage = () => {
      try {
        const storedToken = localStorage.getItem("accessToken")
        const storedUser = localStorage.getItem("user")
        if (storedToken && storedUser) {
          setState({
            user: JSON.parse(storedUser),
            token: storedToken,
            isAuthenticated: true,
            isLoading: false,
          })
        } else {
          setState({
            user: null,
            token: null,
            isAuthenticated: false,
            isLoading: false,
          })
        }
      } catch {
        localStorage.removeItem("accessToken")
        localStorage.removeItem("refreshToken")
        localStorage.removeItem("user")
        setState({
          user: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
        })
      }
    }

    loadAuthFromStorage()

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "accessToken" || e.key === "user") {
        loadAuthFromStorage()
      }
    }

    window.addEventListener("storage", handleStorageChange)
    return () => window.removeEventListener("storage", handleStorageChange)
  }, [])

  // ——— ربط جلسة Microsoft Clarity بالمستخدم عند توفر بياناته ———
  // يُنفَّذ بعد تسجيل الدخول أو استرجاع الجلسة من localStorage، ويُعاد عند جاهزية سكربت Clarity
  const clarityUserId = state.user?.id
  const clarityUserName = state.user?.name
  const clarityUserPlan = state.user?.plan
  useEffect(() => {
    if (!clarityUserId) return
    return onClarityReady(() => {
      identifyClarityUser(String(clarityUserId), clarityUserName || undefined)
      setClarityTag("authenticated", "true")
      if (clarityUserPlan) setClarityTag("plan", clarityUserPlan)
    })
  }, [clarityUserId, clarityUserName, clarityUserPlan])

  // ——— طلب رمز التحقق ———
  const requestOtp = useCallback(
    async (email: string, options?: RequestOtpOptions): Promise<RequestOtpResult> => {
      const { data: res } = await apiClient.post("/auth/otp/request", {
        email,
        ...(options?.mode ? { mode: options.mode } : {}),
        ...(options?.name ? { name: options.name } : {}),
        ...(options?.companyName ? { companyName: options.companyName } : {}),
      })
      return { message: res.message, retryAfter: res.retryAfter ?? 60 }
    },
    []
  )

  // ——— التحقق من الرمز وإنشاء الجلسة ———
  const verifyOtp = useCallback(
    async (
      email: string,
      code: string,
      redirectUrl?: string,
      options?: VerifyOtpOptions
    ) => {
      const { data: res } = await apiClient.post("/auth/otp/verify", { email, code })
      const { token, refreshToken, data: user, hasWorkspace } = res

      localStorage.setItem("accessToken", token)
      if (refreshToken) {
        localStorage.setItem("refreshToken", refreshToken)
      }
      localStorage.setItem("user", JSON.stringify(user))

      setState({ user, token, isAuthenticated: true, isLoading: false })

      if (options?.stayInPlace) {
        return
      }

      if (redirectUrl) {
        router.push(redirectUrl)
      } else if (hasWorkspace === false) {
        router.push("/auth/register")
      } else {
        router.push("/dashboard")
      }
    },
    [router]
  )

  // ——— تسجيل الخروج ———
  const logout = useCallback(() => {
    localStorage.removeItem("accessToken")
    localStorage.removeItem("refreshToken")
    localStorage.removeItem("user")
    localStorage.removeItem("active_workspace_id")
    // إنهاء جلسة لوحة تحكم المنصة إن كانت نشطة لضمان عدم بقاء الجلسة بعد خروج المستخدم
    fetch("/api/admin/auth/logout", { method: "POST" }).catch(() => {})
    setState({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
    })
    router.push("/")
  }, [router])

  // ——— تحديث بيانات المستخدم محلياً ———
  const updateUser = useCallback((data: Partial<User>) => {
    setState((prev) => {
      if (!prev.user) return prev
      const updatedUser = { ...prev.user, ...data }
      localStorage.setItem("user", JSON.stringify(updatedUser))
      return { ...prev, user: updatedUser }
    })
  }, [])

  return (
    <AuthContext.Provider
      value={{
        ...state,
        requestOtp,
        verifyOtp,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// ——— Hook ———
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}

export default AuthContext
