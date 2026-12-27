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
  {
    icon: FileText,
    label: "دراسات جدوى احترافية",
    // يتشعّب من النقطة الزرقاء في قلب الشعار (324,332) نحو الصف الأول يساراً (y=50)
    branchPath: "M 324 332 C 305 180, 240 50, 42 50",
    pulseDelay: "0s",
  },
  {
    icon: Calculator,
    label: "نماذج وتوقعات مالية دقيقة",
    // يتشعّب من قلب الشعار نحو الصف الثاني يميناً (y=150)
    branchPath: "M 324 332 C 365 225, 410 150, 558 150",
    pulseDelay: "0.7s",
  },
  {
    icon: BarChart3,
    label: "تحليلات وتقارير ذكية",
    // يتشعّب من قلب الشعار نحو الصف الثالث يساراً (y=250)
    branchPath: "M 324 332 C 250 315, 195 250, 42 250",
    pulseDelay: "1.4s",
  },
  {
    icon: Users,
    label: "مساحات عمل مشتركة للفريق",
    // يتشعّب من قلب الشعار نحو الصف الرابع يميناً (y=350)
    branchPath: "M 324 332 C 390 325, 430 350, 558 350",
    pulseDelay: "2.1s",
  },
  {
    icon: Download,
    label: "تصدير التقارير بصيغ متعددة",
    // يتشعّب من قلب الشعار نحو الصف الخامس يساراً (y=450)
    branchPath: "M 324 332 C 265 405, 215 450, 42 450",
    pulseDelay: "2.8s",
  },
  {
    icon: Zap,
    label: "نتائج فورية في دقائق",
    // يتشعّب من قلب الشعار نحو الصف السادس يميناً (y=550)
    branchPath: "M 324 332 C 335 450, 390 550, 558 550",
    pulseDelay: "3.5s",
  },
] as const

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
        {/* شبكة معمارية دقيقة + هالة ضوئية ناعمة */}
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                "linear-gradient(to right, #FFFFFF 1px, transparent 1px), linear-gradient(to bottom, #FFFFFF 1px, transparent 1px)",
              backgroundSize: "48px 48px",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 62%, rgba(59, 107, 255, 0.16) 0%, rgba(26, 75, 230, 0.05) 36%, transparent 68%)",
            }}
          />

          {/* النقطة الزرقاء السفلية المتحركة بتوهّج ناعم */}
          <span className="auth-floating-orb absolute bottom-24 left-24 flex h-4 w-4 items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-brand-blue/50 blur-[5px]" />
            <span className="absolute h-6 w-6 rounded-full border border-blue-400/35 animate-ping motion-reduce:animate-none" />
            <span className="relative h-3 w-3 rounded-full bg-[#3B6BFF] shadow-[0_0_14px_rgba(59,107,255,0.9)]" />
          </span>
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

          {/* مساحة التشعّب: اللوجو كخلفية ناعمة في المنتصف + مسارات متشعّبة إلى المزايا الست */}
          <div className="relative mt-8 flex-1 min-h-[460px]">
            {/* 1) اللوجو كخلفية شفافة وهادئة في المنتصف + النقطة الزرقاء المتحركة بداخله */}
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 64 64"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-[260px] h-[260px] xl:w-[310px] xl:h-[310px] overflow-visible"
              >
                <defs>
                  <linearGradient id="auth-logo-stroke" x1="32" y1="0" x2="32" y2="64" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.13" />
                    <stop offset="55%" stopColor="#85A6FF" stopOpacity="0.11" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.04" />
                  </linearGradient>
                  <radialGradient id="auth-logo-core-glow" cx="50%" cy="55%" r="50%">
                    <stop offset="0%" stopColor="#3B6BFF" stopOpacity="0.22" />
                    <stop offset="55%" stopColor="#1A4BE6" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#1A4BE6" stopOpacity="0" />
                  </radialGradient>
                  <filter id="auth-dot-glow" x="-120%" y="-120%" width="340%" height="340%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* هالة خلفية خفيفة داخل إطار اللوجو */}
                <circle cx="32" cy="34" r="30" fill="url(#auth-logo-core-glow)" />

                {/* ظل خفيف جداً لإطار الشعار المعماري */}
                <path
                  d="M1.4 62.6V1.4H62.6V62.6H46.9V17.2H17.1V62.6Z"
                  fill="rgba(59, 107, 255, 0.028)"
                  stroke="url(#auth-logo-stroke)"
                  strokeWidth={1.6}
                  strokeLinejoin="round"
                />

                {/* النقطة الزرقاء الأيقونية داخل اللوجو تتحرك بنعومة وتبث نبضة ضوئية */}
                <g className="auth-dot-orbit">
                  <circle
                    cx="38.3"
                    cy="39.9"
                    r="4.2"
                    fill="none"
                    stroke="#3B6BFF"
                    strokeWidth="0.9"
                    className="auth-dot-ripple"
                  />
                  <circle
                    cx="38.3"
                    cy="39.9"
                    r="6.5"
                    fill="#3B6BFF"
                    opacity="0.18"
                  />
                  <circle
                    cx="38.3"
                    cy="39.9"
                    r="3.2"
                    fill="#3B6BFF"
                    filter="url(#auth-dot-glow)"
                  />
                </g>
              </svg>
            </div>

            {/* 2) خطوط التشعّب المنبثقة من اللوجو إلى كل ميزة + نقاط ضوء زرقاء تسري على طولها */}
            <svg
              viewBox="0 0 600 600"
              preserveAspectRatio="none"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="auth-branch-left" x1="324" y1="332" x2="42" y2="332" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#3B6BFF" stopOpacity="0.48" />
                  <stop offset="45%" stopColor="#5A82FA" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#3B6BFF" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id="auth-branch-right" x1="324" y1="332" x2="558" y2="332" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#3B6BFF" stopOpacity="0.48" />
                  <stop offset="45%" stopColor="#5A82FA" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#3B6BFF" stopOpacity="0.45" />
                </linearGradient>
                <filter id="auth-pulse-glow" x="-150%" y="-150%" width="400%" height="400%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {FEATURES.map((feature, i) => {
                const isLeft = i % 2 === 0
                const strokeId = isLeft ? "url(#auth-branch-left)" : "url(#auth-branch-right)"
                return (
                  <g key={feature.label}>
                    {/* المسار الأساسي للتشعّب */}
                    <path
                      d={feature.branchPath}
                      stroke={strokeId}
                      strokeWidth="1.25"
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                    />
                    {/* نبض منقط خفيف يسري من اللوجو نحو الميزة */}
                    <path
                      d={feature.branchPath}
                      stroke="#5A82FA"
                      strokeOpacity="0.32"
                      strokeWidth="1.4"
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                      className="auth-branch-flow"
                    />
                    {/* نقطة زرقاء مضيئة تنطلق من اللوجو وتتبع مسار التشعّب حتى الأيقونة */}
                    <circle
                      r="3"
                      fill="#5A82FA"
                      filter="url(#auth-pulse-glow)"
                      opacity="0.9"
                    >
                      <animateMotion
                        dur="4.2s"
                        begin={feature.pulseDelay}
                        repeatCount="indefinite"
                        path={feature.branchPath}
                        keyPoints="0;1"
                        keyTimes="0;1"
                        calcMode="spline"
                        keySplines="0.4 0 0.2 1"
                      />
                      <animate
                        attributeName="opacity"
                        values="0;0.95;0.85;0"
                        keyTimes="0;0.12;0.85;1"
                        dur="4.2s"
                        begin={feature.pulseDelay}
                        repeatCount="indefinite"
                      />
                    </circle>
                  </g>
                )
              })}
            </svg>

            {/* 3) المزايا الست — موزّعة على شبكة 6 صفوف متساوية لتتطابق تماماً مع مسارات التشعّب */}
            <ul className="relative z-10 grid grid-rows-6 h-full">
              {FEATURES.map(({ icon: Icon, label }, i) => {
                const isLeft = i % 2 === 0
                return (
                  <li
                    key={label}
                    style={{ animationDelay: `${i * 90}ms` }}
                    className={`flex items-center gap-4 w-full ${
                      isLeft
                        ? "flex-row-reverse auth-emerge-left"
                        : "auth-emerge-right"
                    }`}
                  >
                    <span className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
                      <span className="absolute h-12 w-12 rotate-45 rounded-xl border border-brand-blue bg-brand-navy/90 shadow-[0_0_24px_rgba(59,107,255,0.45)]" />
                      <span className="absolute h-12 w-12 rotate-45 rounded-xl bg-brand-blue/15" />
                      <Icon className="relative h-5 w-5 text-white" strokeWidth={1.7} />
                    </span>
                    <span className="h-px w-5 rounded-full bg-gradient-to-r from-brand-blue to-blue-400/70 shrink-0" />
                    <span className="text-base xl:text-lg font-medium text-white drop-shadow-[0_2px_10px_rgba(15,20,30,0.95)]">
                      {label}
                    </span>
                  </li>
                )
              })}
            </ul>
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
