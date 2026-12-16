import React from "react"
import Link from "next/link"
import { EnterplanLogo } from "@/components/brand/EnterplanLogo"

interface AuthLayoutProps {
  children: React.ReactNode
  title?: string
  subtitle?: string
  /** عنوان اللوحة الجانبية (البراندينق) — بشقّين لسطرين */
  brandHeading?: React.ReactNode
  /** الفقرة تحت العنوان في اللوحة الجانبية */
  brandSubtitle?: string
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  title,
  subtitle,
  brandHeading = (
    <>
      أنشئ دراسة جدوى
      <br />
      احترافية في دقائق
    </>
  ),
  brandSubtitle = "منصة متكاملة تساعدك في تحويل أفكارك إلى خطط عمل استراتيجية ومالية قابلة للتنفيذ.",
}) => {
  return (
    <div className="min-h-screen flex font-sans" dir="rtl">
      {/* الجانب الأيسر — البراندينق */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-brand-navy">
        {/* شبكة معمارية دقيقة — تعكس هندسة الشعار */}
        <div className="absolute inset-0" aria-hidden="true">
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #FFFFFF 1px, transparent 1px), linear-gradient(to bottom, #FFFFFF 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[420px] border border-white/[0.08] rounded-xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-[38%] w-[220px] h-[340px] border border-white/[0.08] rounded-t-xl border-b-0" />
          <div className="absolute bottom-24 left-24 w-3 h-3 rounded-full bg-brand-blue" />
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center w-full px-12 text-center text-white">
          {/* اللوجو */}
          <Link href="/" className="flex items-center gap-3 mb-10">
            <EnterplanLogo tone="light" size={40} />
          </Link>

          <h2 className="text-3xl font-bold leading-tight tracking-[-0.02em] mb-4 text-white">
            {brandHeading}
          </h2>
          <p className="text-[#9BA6BC] text-base leading-relaxed max-w-md">
            {brandSubtitle}
          </p>

          {/* مؤشرات الثقة */}
          <div className="mt-12 grid grid-cols-3 divide-x divide-x-reverse divide-white/10 border-y border-white/10 py-6 w-full max-w-md text-center">
            <div className="flex flex-col items-center">
              <span className="text-2xl font-bold tracking-[-0.02em]">+5,000</span>
              <span className="text-xs text-[#9BA6BC] mt-1">دراسة مُنجزة</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-bold tracking-[-0.02em]">98%</span>
              <span className="text-xs text-[#9BA6BC] mt-1">نسبة الرضا</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-2xl font-bold tracking-[-0.02em]">3 دقائق</span>
              <span className="text-xs text-[#9BA6BC] mt-1">متوسط الإنجاز</span>
            </div>
          </div>
        </div>
      </div>

      {/* الجانب الأيمن — النموذج */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 bg-canvas relative">
        {/* لوجو الموبايل */}
        <div className="lg:hidden flex items-center gap-2 mb-8">
          <Link href="/" className="flex items-center gap-2">
            <EnterplanLogo size={32} />
          </Link>
        </div>

        <div className="w-full max-w-md">
          {title && (
            <div className="mb-8 text-center">
              <h1 className="text-display text-ink">{title}</h1>
              {subtitle && (
                <p className="mt-2 text-sm text-ink-secondary">{subtitle}</p>
              )}
            </div>
          )}

          {children}
        </div>

        {/* فوتر صغير */}
        <p className="absolute bottom-6 text-xs text-ink-muted">
          &copy; {new Date().getFullYear()} Enterplan. جميع الحقوق محفوظة.
        </p>
      </div>
    </div>
  )
}

export default AuthLayout
