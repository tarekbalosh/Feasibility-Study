import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/router"
import {
  Loader2,
  Menu,
  X,
  ChevronLeft,
  Mail,
  MapPin,
  Heart,
  Linkedin,
  Facebook,
} from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { useWorkspace } from "@/context/WorkspaceContext"
import { StartWorkspaceButton } from "@/components/workspace/StartWorkspaceButton"
import { AddTeamButton } from "@/components/workspace/AddTeamButton"
import { Breadcrumb } from "@/components/Breadcrumb"
import { EnterplanLogo } from "@/components/brand/EnterplanLogo"

const XBrandIcon: React.FC<{ className?: string }> = ({ className = "w-4 h-4" }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
)

const footerSections = [
  {
    title: "الروابط السريعة",
    links: [
      { name: "الرئيسية", path: "/" },
      { name: "كتالوج الأدوات", path: "/tools" },
      { name: "المميزات", path: "/features" },
    ],
  },
  {
    title: "الدعم والخصوصية",
    links: [
      { name: "من نحن", path: "/about" },
      { name: "اتصل بنا", path: "/contact" },
      { name: "سياسة الخصوصية", path: "/privacy" },
      { name: "شروط الخدمة", path: "/terms" },
    ],
  },
]

const socialLinks = [
  { name: "إكس (X)", href: "#", Icon: XBrandIcon },
  { name: "لينكد إن", href: "#", Icon: Linkedin },
  { name: "فيسبوك", href: "#", Icon: Facebook },
]

interface PublicLayoutProps {
  children: React.ReactNode
}

export const PublicLayout: React.FC<PublicLayoutProps> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false)
  const router = useRouter()
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth()
  const { workspace } = useWorkspace()

  // المستخدم المسجّل دخوله يبقى داخل لوحة القيادة ولا يعود للموقع العام إلا بعد تسجيل الخروج
  useEffect(() => {
    if (isAuthLoading || !router.isReady) return
    if (isAuthenticated) {
      router.replace("/dashboard/Overview")
    }
  }, [isAuthLoading, isAuthenticated, router])

  if (!isAuthLoading && isAuthenticated) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center" dir="rtl">
        <div className="flex flex-col items-center gap-3 text-center px-4">
          <Loader2 className="w-8 h-8 text-brand-blue animate-spin" />
          <p className="text-sm text-ink-secondary font-medium">
            جارٍ تحويلك إلى لوحة القيادة...
          </p>
        </div>
      </div>
    )
  }

  const navLinks = [
    { name: "الرئيسية", path: "/" },
    { name: "الأدوات", path: "/tools" },
    { name: "المميزات", path: "/features" },
    { name: "من نحن", path: "/about" },
    { name: "تواصل معنا", path: "/contact" },
  ]

  const isActive = (path: string) => router.pathname === path

  return (
    <div className="min-h-screen flex flex-col bg-canvas font-sans" dir="rtl">
      {/* Navbar */}
      <header className="sticky top-0 z-50 bg-surface/90 backdrop-blur-md border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo & Workspace Identity */}
            <div className="flex items-center gap-2 min-w-0">
              <Link href="/" aria-label="Enterplan — الصفحة الرئيسية" className="flex items-center shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25">
                <EnterplanLogo size={28} />
              </Link>
              {workspace && (
                <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <span className="w-px h-5 bg-slate-300 shrink-0" aria-hidden="true" />
                  <Link
                    href="/dashboard/Overview"
                    title={`الانتقال إلى لوحة تحكم ${workspace.name}`}
                    className="text-xs sm:text-sm font-semibold text-indigo-600 hover:text-indigo-800 hover:underline transition-colors truncate max-w-[5.5rem] sm:max-w-[12rem]"
                  >
                    {workspace.name}
                  </Link>
                </span>
              )}
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.path}
                  href={link.path}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
                    isActive(link.path)
                      ? "bg-brand-blue-light text-brand-blue font-semibold"
                      : "text-ink-secondary hover:text-ink hover:bg-surface-subtle"
                  }`}
                >
                  {link.name}
                </Link>
              ))}
            </nav>

            {/* Auth Buttons */}
            <div className="hidden md:flex items-center gap-4">
              <AddTeamButton className="text-sm font-medium text-indigo-600 hover:text-indigo-700 px-3 py-2 transition-colors duration-150" />
              <StartWorkspaceButton className="btn-primary whitespace-nowrap" />
            </div>

            {/* Mobile menu button */}
            <div className="md:hidden flex items-center">
              <button
                onClick={() => setIsOpen(!isOpen)}
                className="inline-flex items-center justify-center p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 focus:outline-none"
              >
                {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {isOpen && (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 pt-2 pb-4 space-y-1">
            {workspace && (
              <div className="px-3 pb-2 mb-1 border-b border-slate-100 text-sm flex items-center justify-between">
                <span className="text-slate-400">مساحة العمل:</span>
                <Link
                  href="/dashboard/Overview"
                  onClick={() => setIsOpen(false)}
                  className="font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  {workspace.name}
                </Link>
              </div>
            )}
            {navLinks.map((link) => (
              <Link
                key={link.path}
                href={link.path}
                onClick={() => setIsOpen(false)}
                className={`block px-3 py-2 rounded-md text-base font-medium ${
                  isActive(link.path) ? "bg-indigo-50 text-indigo-600" : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {link.name}
              </Link>
            ))}
            <div className="pt-4 border-t border-slate-100 flex flex-col gap-2">
              <AddTeamButton
                onNavigate={() => setIsOpen(false)}
                className="w-full text-center text-indigo-600 hover:bg-indigo-50 px-3 py-2.5 rounded-md text-base font-medium transition-colors"
              />
              <StartWorkspaceButton
                onNavigate={() => setIsOpen(false)}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2.5 rounded-md text-base font-semibold"
              />
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-grow">
        {/* Breadcrumb — يظهر في صفحات /tools/* الداخلية */}
        {router.pathname.startsWith("/tools/") && (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-0">
              <Breadcrumb />
            </div>
          )}
        {children}
      </main>

      {/* Footer */}
      <footer className="relative bg-brand-navy text-[#9BA6BC] overflow-hidden">
        {/* شريط تدرّج علوي */}
        <div className="h-px w-full bg-white/10" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-10">
            {/* العلامة التجارية */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <Link href="/" className="flex items-center gap-2 w-fit group">
                <EnterplanLogo tone="light" size={28} />
              </Link>
              <p className="text-sm leading-relaxed text-[#9BA6BC] max-w-xs">
                المنصة المتكاملة الأولى في الوطن العربي لمساعدة رواد الأعمال على إعداد الخطط الاستراتيجية ودراسات الجدوى والخطط المالية بدقة وسهولة.
              </p>

              {/* شبكات التواصل */}
              <div className="flex items-center gap-3 pt-1">
                {socialLinks.map(({ name, href, Icon }) => (
                  <a
                    key={name}
                    href={href}
                    aria-label={name}
                    title={name}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-[#9BA6BC] hover:text-white hover:bg-brand-blue hover:border-brand-blue transition-colors duration-150"
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                ))}
              </div>
            </div>

            {/* روابط */}
            {footerSections.map((section) => (
              <div key={section.title} className="lg:col-span-2 min-w-0">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white mb-5">
                  <span className="w-1 h-4 rounded-full bg-brand-blue shrink-0" />
                  <span>{section.title}</span>
                </h3>
                <ul className="space-y-3.5 text-sm">
                  {section.links.map((link) => (
                    <li key={link.path}>
                      <Link
                        href={link.path}
                        className="group inline-flex items-center gap-2 text-[#9BA6BC] hover:text-white transition-colors duration-150 leading-normal"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 shrink-0 text-[#3B6BFF] opacity-70 group-hover:opacity-100 group-hover:-translate-x-0.5 transition-all duration-150" />
                        <span>{link.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {/* تواصل معنا */}
            <div className="lg:col-span-4 min-w-0">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white mb-5">
                <span className="w-1 h-4 rounded-full bg-brand-blue shrink-0" />
                <span>تواصل معنا</span>
              </h3>
              <ul className="space-y-3.5 text-sm">
                <li>
                  <a
                    href="mailto:support@enterplan.io"
                    className="inline-flex items-center gap-2.5 text-[#9BA6BC] hover:text-white transition-colors duration-150"
                  >
                    <Mail className="w-4 h-4 shrink-0 text-[#3B6BFF]" />
                    <span dir="ltr">support@enterplan.io</span>
                  </a>
                </li>
                <li className="flex items-start gap-2.5 text-[#9BA6BC]">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-[#3B6BFF]" />
                  <span dir="ltr" className="text-right">Taman Putra Sulaiman, Selangor, 68000 Ampang.</span>
                </li>
              </ul>
            </div>
          </div>

          {/* الشريط السفلي */}
          <div className="mt-12 border-t border-white/10 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
            <div className="flex flex-col items-center md:items-start gap-1.5 text-center md:text-right">
              <p className="text-[#9BA6BC]">
                <span dir="ltr" className="inline-block">
                  &copy; {new Date().getFullYear()} Enterplan.
                </span>{" "}
                جميع الحقوق محفوظة.
              </p>
              <p dir="ltr" className="text-[#8792A8]">
                Developed by{" "}
                <a
                  href="https://www.corelogic-system.my/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#3B6BFF] hover:underline transition-all"
                >
                  CoreLogic Systems
                </a>
              </p>
            </div>
            <p className="flex items-center gap-1.5 text-[#9BA6BC]">
              صُنع بشغف لرواد الأعمال العرب
              <Heart className="w-3.5 h-3.5 text-[#3B6BFF] fill-[#3B6BFF]" />
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default PublicLayout
