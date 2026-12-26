import React from "react"
import Link from "next/link"
import { FileText, Calculator, BarChart3, Users, Download, Zap } from "lucide-react"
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

const FEATURES = [
  { icon: FileText, label: "دراسات جدوى احترافية" },
  { icon: Calculator, label: "نماذج وتوقعات مالية دقيقة" },
  { icon: BarChart3, label: "تحليلات وتقارير ذكية" },
  { icon: Users, label: "مساحات عمل مشتركة للفريق" },
  { icon: Download, label: "تصدير التقارير بصيغ متعددة" },
  { icon: Zap, label: "نتائج فورية في دقائق" },
]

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
          <div className="absolute bottom-24 left-24 w-3 h-3 rounded-full bg-brand-blue" />
        </div>

        <div className="relative z-10 flex flex-col w-full h-full min-h-screen px-10 xl:px-14 py-10 text-white">
          {/* اللوجو */}
          <Link href="/" className="flex items-center gap-3 self-start">
            <EnterplanLogo tone="light" size={36} />
          </Link>

          <h2 className="mt-8 text-2xl xl:text-3xl font-bold leading-[1.4] tracking-[-0.02em] text-white">
            {brandHeading}
          </h2>
          <p className="mt-3 text-[#B4BDD0] text-sm leading-relaxed max-w-lg">
            {brandSubtitle}
          </p>

          {/* المزايا — تملأ كامل القسم */}
          <ul className="mt-8 flex flex-col flex-1 justify-between gap-2">
            {FEATURES.map(({ icon: Icon, label }, i) => (
              <li
                key={label}
                className={`flex items-center gap-4 w-full ${i % 2 === 0 ? "flex-row-reverse" : ""}`}
              >
                <span className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
                  <span className="absolute h-12 w-12 rotate-45 rounded-xl border border-brand-blue bg-brand-blue/10 shadow-[0_0_24px_rgba(59,91,255,0.45)]" />
                  <Icon className="relative h-5 w-5 text-white" strokeWidth={1.7} />
                </span>
                <span className="h-px w-5 rounded-full bg-brand-blue" />
                <span className="text-base xl:text-lg font-medium text-white">{label}</span>
              </li>
            ))}
          </ul>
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
