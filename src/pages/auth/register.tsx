import React, { useState } from "react"
import Head from "next/head"
import { useRouter } from "next/router"
import { AuthLayout } from "@/layouts/AuthLayout"
import { AuthCard, type AuthMode } from "@/components/auth/AuthCard"

/**
 * بوّابة المصادقة الموحّدة — تشمل تبويبَي "تسجيل الدخول" و"إنشاء حساب جديد"
 * بالبريد فقط، بلا كلمة مرور وبلا رمز تحقق.
 */
export default function RegisterPage() {
  const router = useRouter()
  const [activeMode, setActiveMode] = useState<AuthMode>("login")

  const returnToRaw = router.query.returnTo
  const returnTo = Array.isArray(returnToRaw) ? returnToRaw[0] : returnToRaw

  // مسارات داخلية فقط — قيمة خارجية تصبح تحويلاً مفتوحاً
  const safeReturnTo =
    returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//")
      ? returnTo
      : undefined

  const isJoiningWorkspace = Boolean(safeReturnTo?.startsWith("/invite/accept"))

  const pageTitle = isJoiningWorkspace
    ? "انضم إلى مساحة العمل"
    : activeMode === "signup"
      ? "إنشاء حسابك"
      : "تسجيل الدخول"

  return (
    <>
      <Head>
        <title>{pageTitle} — Feasibility Suite</title>
        <meta
          name="description"
          content="سجّل دخولك أو أنشئ مساحة عملك المجانية على Feasibility Suite بالبريد الإلكتروني فقط — بلا كلمة مرور، وابدأ بإعداد دراسات الجدوى وتحليلاتك الاستراتيجية."
        />
      </Head>

      <AuthLayout
        brandHeading={
          <>
            أنشئ مساحة عملك
            <br />
            الخاصة في دقائق
          </>
        }
        brandSubtitle="بيت واحد لأدواتك ودراساتك وفريقك — أنشئها بلا كلمة مرور، وابدأ استخدام أدوات دراسة الجدوى والتحليل فوراً."
      >
        <AuthCard
          redirectTo={safeReturnTo}
          isJoiningWorkspace={isJoiningWorkspace}
          onModeChange={setActiveMode}
        />
      </AuthLayout>
    </>
  )
}
