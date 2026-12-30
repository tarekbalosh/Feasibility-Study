import React, { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/router"
import {
  Loader2,
  Menu,
  X,
  ChevronLeft,
  ChevronDown,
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
import {
  ExitIntentFeedbackModal,
  MobileInlineFeedbackPrompt,
} from "@/components/feedback/VisitorFeedbackPrompt"
import {
  TOOL_STATUS_LABELS,
  getAllTools,
  getToolPath,
} from "@/config/tools.registry"
import { useEnabledTools } from "@/hooks/useEnabledTools"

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
  const [isToolsDropdownOpen, setIsToolsDropdownOpen] = useState(false)
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false)
  const toolsDropdownRef = useRef<HTMLDivElement | null>(null)
  const toolsCloseTimerRef = useRef<number | null>(null)
  const router = useRouter()
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth()
  const { workspace } = useWorkspace()
  const { isToolDisabled, isLoading: isToolsLoading } = useEnabledTools()
  const rawTools = getAllTools()
  const activeDropdownTools = rawTools.filter(
    (t) => !isToolDisabled(t.slug) && t.status !== "soon"
  )
  const soonDropdownTools = rawTools.filter(
    (t) => isToolDisabled(t.slug) || t.status === "soon"
  )
  const dropdownTools = [...activeDropdownTools, ...soonDropdownTools]

  // إغلاق قائمة الأدوات عند النقر خارجها أو الضغط على Escape
  useEffect(() => {
    if (!isToolsDropdownOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (
        toolsDropdownRef.current &&
        !toolsDropdownRef.current.contains(e.target as Node)
      ) {
        setIsToolsDropdownOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsToolsDropdownOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    window.addEventListener("keydown", handleEsc)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      window.removeEventListener("keydown", handleEsc)
    }
  }, [isToolsDropdownOpen])

  // إغلاق القوائم عند تغيّر المسار
  useEffect(() => {
    setIsToolsDropdownOpen(false)
    setIsMobileToolsOpen(false)
    setIsOpen(false)
  }, [router.asPath])

  useEffect(() => {
    return () => {
      if (toolsCloseTimerRef.current) {
        window.clearTimeout(toolsCloseTimerRef.current)
      }
    }
  }, [])

  const openToolsDropdown = () => {
    if (toolsCloseTimerRef.current) {
      window.clearTimeout(toolsCloseTimerRef.current)
      toolsCloseTimerRef.current = null
    }
    setIsToolsDropdownOpen(true)
  }

  const scheduleCloseToolsDropdown = () => {
    if (toolsCloseTimerRef.current) {
      window.clearTimeout(toolsCloseTimerRef.current)
    }
    toolsCloseTimerRef.current = window.setTimeout(() => {
      setIsToolsDropdownOpen(false)
    }, 150)
  }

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
  const isToolsActive = router.pathname === "/tools" || router.pathname.startsWith("/tools/")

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
              {navLinks.map((link) => {
                if (link.path === "/tools") {
                  return (
                    <div
                      key={link.path}
                      ref={toolsDropdownRef}
                      className="relative"
                      onMouseEnter={openToolsDropdown}
                      onMouseLeave={scheduleCloseToolsDropdown}
                    >
                      <button
                        type="button"
                        onClick={() => setIsToolsDropdownOpen((prev) => !prev)}
                        aria-expanded={isToolsDropdownOpen}
                        aria-haspopup="menu"
                        className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25 ${
                          isToolsActive || isToolsDropdownOpen
                            ? "bg-brand-blue-light text-brand-blue font-semibold"
                            : "text-ink-secondary hover:text-ink hover:bg-surface-subtle"
                        }`}
                      >
                        <span>{link.name}</span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-150 ${
                            isToolsDropdownOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {isToolsDropdownOpen && (
                        <div
                          role="menu"
                          aria-label="قائمة الأدوات"
                          className="absolute start-0 top-full mt-2 w-[312px] bg-surface rounded-2xl border border-line/80 shadow-[0_18px_45px_-12px_rgba(15,23,42,0.16)] p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
                        >
                          <div className="max-h-[68vh] overflow-y-auto space-y-0.5">
                            {isToolsLoading && dropdownTools.length === 0 ? (
                              <div className="flex items-center justify-center gap-2 py-5 text-xs text-ink-muted">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>جارٍ تحميل الأدوات...</span>
                              </div>
                            ) : dropdownTools.length === 0 ? (
                              <div className="py-4 px-3 text-center text-xs text-ink-muted">
                                لا توجد أدوات متاحة حاليًا.
                              </div>
                            ) : (
                              <>
                                {activeDropdownTools.map((tool) => {
                                  const ToolIcon = tool.icon
                                  return (
                                    <Link
                                      key={tool.slug}
                                      href={getToolPath(tool.slug)}
                                      role="menuitem"
                                      onClick={() => setIsToolsDropdownOpen(false)}
                                      className="group flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-brand-blue-light/55 transition-colors"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span
                                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-transform duration-150 group-hover:scale-105 ${tool.accent.bg} ${tool.accent.border} ${tool.accent.text}`}
                                        >
                                          <ToolIcon className="w-4 h-4" />
                                        </span>
                                        <span className="text-[13px] font-semibold text-ink group-hover:text-brand-blue truncate transition-colors">
                                          {tool.name}
                                        </span>
                                      </div>
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 bg-warning-light text-amber-700 border-amber-200/80">
                                        {TOOL_STATUS_LABELS.beta}
                                      </span>
                                    </Link>
                                  )
                                })}

                                {activeDropdownTools.length > 0 && soonDropdownTools.length > 0 && (
                                  <div className="my-1.5 mx-2 h-px bg-line/70" aria-hidden="true" />
                                )}

                                {soonDropdownTools.map((tool) => {
                                  const ToolIcon = tool.icon
                                  const isDisabled = isToolDisabled(tool.slug)
                                  const rowContent = (
                                    <>
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-line/70 bg-surface-subtle/80 text-ink-muted/80">
                                          <ToolIcon className="w-4 h-4" />
                                        </span>
                                        <span className="text-[13px] font-medium text-ink-secondary/70 truncate">
                                          {tool.name}
                                        </span>
                                      </div>
                                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 bg-surface-subtle text-ink-muted border-line/80">
                                        {TOOL_STATUS_LABELS.soon}
                                      </span>
                                    </>
                                  )

                                  if (isDisabled) {
                                    return (
                                      <div
                                        key={tool.slug}
                                        aria-disabled="true"
                                        className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl cursor-not-allowed select-none"
                                      >
                                        {rowContent}
                                      </div>
                                    )
                                  }

                                  return (
                                    <Link
                                      key={tool.slug}
                                      href={getToolPath(tool.slug)}
                                      role="menuitem"
                                      onClick={() => setIsToolsDropdownOpen(false)}
                                      className="group flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-surface-subtle transition-colors"
                                    >
                                      {rowContent}
                                    </Link>
                                  )
                                })}
                              </>
                            )}
                          </div>

                          <div className="mt-2 pt-2 border-t border-line/70">
                            <Link
                              href="/tools"
                              role="menuitem"
                              onClick={() => setIsToolsDropdownOpen(false)}
                              className="flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold text-brand-blue hover:bg-brand-blue-light/60 transition-colors"
                            >
                              <span>عرض جميع الأدوات</span>
                              <ChevronLeft className="w-4 h-4" />
                            </Link>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                }

                return (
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
                )
              })}
            </nav>

            {/* Auth Buttons */}
            <div className="hidden md:flex items-center gap-4">
              <AddTeamButton className="text-sm font-medium text-indigo-600 hover:text-indigo-700 px-3 py-2 transition-colors duration-150" />
              <StartWorkspaceButton className="btn-primary whitespace-nowrap" />
            </div>

            {/* Mobile menu button */}
            <div className="md:hidden flex items-center">
              <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                aria-expanded={isOpen}
                aria-label={isOpen ? "إغلاق القائمة" : "فتح القائمة"}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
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
            {navLinks.map((link) => {
              if (link.path === "/tools") {
                return (
                  <div key={link.path} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => setIsMobileToolsOpen((prev) => !prev)}
                      aria-expanded={isMobileToolsOpen}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-base font-medium ${
                        isToolsActive ? "bg-indigo-50 text-indigo-600" : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <span>{link.name}</span>
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-150 ${
                          isMobileToolsOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isMobileToolsOpen && (
                      <div className="ps-3 ms-2 border-s border-slate-200 space-y-1 pb-1">
                        {dropdownTools.map((tool) => {
                          const ToolIcon = tool.icon
                          const isDisabled = isToolDisabled(tool.slug)
                          const isSoon = tool.status === "soon"

                          if (isDisabled) {
                            return (
                              <div
                                key={tool.slug}
                                aria-disabled="true"
                                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-sm text-slate-400 opacity-70 cursor-not-allowed select-none"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <ToolIcon className="w-4 h-4 shrink-0 text-slate-400" />
                                  <span className="truncate">{tool.name}</span>
                                </div>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 bg-slate-100 text-slate-500 border-slate-200">
                                  {TOOL_STATUS_LABELS.soon}
                                </span>
                              </div>
                            )
                          }

                          return (
                            <Link
                              key={tool.slug}
                              href={getToolPath(tool.slug)}
                              onClick={() => {
                                setIsOpen(false)
                                setIsMobileToolsOpen(false)
                              }}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <ToolIcon className={`w-4 h-4 shrink-0 ${tool.accent.text}`} />
                                <span className="truncate">{tool.name}</span>
                              </div>
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                                  isSoon
                                    ? "bg-slate-100 text-slate-500 border-slate-200"
                                    : "bg-warning-light text-amber-700 border-amber-200"
                                }`}
                              >
                                {isSoon ? TOOL_STATUS_LABELS.soon : TOOL_STATUS_LABELS.beta}
                              </span>
                            </Link>
                          )
                        })}
                        <Link
                          href="/tools"
                          onClick={() => {
                            setIsOpen(false)
                            setIsMobileToolsOpen(false)
                          }}
                          className="flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-semibold text-brand-blue hover:bg-brand-blue-light"
                        >
                          <span>عرض جميع الأدوات</span>
                          <ChevronLeft className="w-4 h-4" />
                        </Link>
                      </div>
                    )}
                  </div>
                )
              }

              return (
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
              )
            })}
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

      {/* دعوة خفيفة داخل الصفحة للجوال بدل الاعتماد على حركة المؤشر */}
      <MobileInlineFeedbackPrompt />

      {/* نافذة ملاحظات اختيارية عند نية المغادرة على الكمبيوتر */}
      <ExitIntentFeedbackModal />

      {/* Footer */}
      <footer className="relative bg-brand-navy text-[#CBD5E1] overflow-hidden">
        {/* شريط تدرّج علوي ناعم */}
        <div className="h-px w-full bg-gradient-to-l from-transparent via-[#60A5FA]/50 to-transparent" />
        {/* إضاءة خلفية هادئة */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-1/4 h-48 w-96 rounded-full bg-brand-blue/10 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
            {/* العلامة التجارية */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              <Link href="/" className="flex items-center gap-2 w-fit group">
                <EnterplanLogo tone="light" size={28} />
              </Link>
              <p className="text-sm leading-relaxed text-[#CBD5E1] max-w-xs">
                المنصة المتكاملة في الوطن العربي لمساعدة رواد الأعمال على إعداد الخطط الاستراتيجية ودراسات الجدوى بدقة وسهولة.
              </p>

              {/* شبكات التواصل */}
              <div className="flex items-center gap-2.5 pt-1">
                {socialLinks.map(({ name, href, Icon }) => (
                  <a
                    key={name}
                    href={href}
                    aria-label={name}
                    title={name}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/15 flex items-center justify-center text-[#E2E8F0] hover:text-white hover:bg-brand-blue hover:border-brand-blue hover:-translate-y-0.5 transition-all duration-200"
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
                  <span className="w-1 h-3.5 rounded-full bg-[#60A5FA] shrink-0" />
                  <span>{section.title}</span>
                </h3>
                <ul className="space-y-3 text-sm">
                  {section.links.map((link) => (
                    <li key={link.path}>
                      <Link
                        href={link.path}
                        className="group inline-flex items-center gap-2 text-[#CBD5E1] hover:text-white transition-colors duration-150 leading-normal"
                      >
                        <ChevronLeft className="w-3.5 h-3.5 shrink-0 text-[#60A5FA] opacity-80 group-hover:opacity-100 group-hover:-translate-x-0.5 transition-all duration-150" />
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
                <span className="w-1 h-3.5 rounded-full bg-[#60A5FA] shrink-0" />
                <span>تواصل معنا</span>
              </h3>
              <ul className="space-y-3 text-sm">
                <li>
                  <a
                    href="mailto:support@entrplan.com"
                    className="group inline-flex items-center gap-3 text-[#E2E8F0] hover:text-white transition-colors duration-150"
                  >
                    <span className="w-8 h-8 rounded-lg bg-white/[0.08] border border-white/15 group-hover:bg-brand-blue/25 group-hover:border-[#60A5FA]/50 flex items-center justify-center shrink-0 transition-colors">
                      <Mail className="w-3.5 h-3.5 text-[#60A5FA]" />
                    </span>
                    <span dir="ltr" className="text-[13px] sm:text-sm">
                      support@entrplan.com
                    </span>
                  </a>
                </li>
                <li className="flex items-center gap-3 text-[#CBD5E1]">
                  <span className="w-8 h-8 rounded-lg bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
                    <MapPin className="w-3.5 h-3.5 text-[#60A5FA]" />
                  </span>
                  <span className="text-[13px] sm:text-sm">ماليزيا، كوالالمبور</span>
                </li>
              </ul>
            </div>
          </div>

          {/* الشريط السفلي */}
          <div className="mt-12 pt-6 relative flex flex-col md:flex-row items-center justify-between gap-4 text-xs">
            <div
              aria-hidden="true"
              className="absolute top-0 inset-x-0 h-px bg-gradient-to-l from-transparent via-white/20 to-transparent"
            />
            <div className="flex flex-col items-center md:items-start gap-1 text-center md:text-right">
              <p className="text-[#B4C0D4]">
                <span dir="ltr" className="inline-block">
                  &copy; {new Date().getFullYear()} Enterplan.
                </span>{" "}
                جميع الحقوق محفوظة.
              </p>
              <p dir="ltr" className="text-[#64748B] text-[11px]">
                Developed by{" "}
                <a
                  href="https://www.corelogic-system.my/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#64748B] hover:text-[#94A3B8] hover:underline transition-colors"
                >
                  CoreLogic Systems
                </a>
              </p>
            </div>
            <p className="flex items-center gap-1.5 text-[#B4C0D4]">
              صُنع بشغف لرواد الأعمال العرب
              <Heart className="w-3.5 h-3.5 text-[#60A5FA] fill-[#60A5FA]" />
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

export default PublicLayout
