import React, { useState } from "react"
import Head from "next/head"
import Link from "next/link"
import {
  ArrowLeft,
  Check,
  Copy,
  Headphones,
  Lightbulb,
  Mail,
  MapPin,
  MessageSquareHeart,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { PublicLayout } from "@/layouts/PublicLayout"
import { SUPPORT_EMAIL } from "@/components/contact/ContactChannels"

const HELP_TOPICS = [
  {
    icon: Headphones,
    title: "الدعم الفني",
    description: "مساعدة في استخدام الأدوات، التقارير، أو أي مشكلة تقنية تواجهك.",
  },
  {
    icon: Lightbulb,
    title: "اقتراح ميزات جديدة",
    description: "ملاحظاتك وأفكارك هي التي تحدّد أولوياتنا القادمة في تطوير إنتربلان.",
  },
  {
    icon: ShieldCheck,
    title: "الحساب ومساحات العمل",
    description: "استفسارات حول إدارة الفريق، الصلاحيات، والأدوات المتاحة لمساحتك.",
  },
]

export default function Contact() {
  const [name, setName] = useState("")
  const [subject, setSubject] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [opened, setOpened] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      // تجاهل خطأ النسخ في المتصفحات غير الداعمة
    }
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    const trimmedMessage = message.trim()
    if (!trimmedMessage) {
      setError("يرجى كتابة رسالتك قبل الإرسال.")
      return
    }

    setError("")

    const finalSubject =
      subject.trim() || "رسالة من صفحة تواصل معنا - Enterplan"
    const bodyLines: string[] = []
    if (name.trim()) {
      bodyLines.push(`الاسم: ${name.trim()}`)
      bodyLines.push("")
    }
    bodyLines.push(trimmedMessage)

    const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
      finalSubject
    )}&body=${encodeURIComponent(bodyLines.join("\r\n"))}`

    window.location.href = mailtoUrl
    setOpened(true)
  }

  return (
    <PublicLayout>
      <Head>
        <title>تواصل معنا | Enterplan</title>
        <meta
          name="description"
          content="نحن هنا لمساعدتك. تواصل مع فريق الدعم في Enterplan لأي استفسار أو اقتراح حول منصتنا."
        />
        <link rel="canonical" href="https://feasibilitysuite.com/contact" />
        <meta property="og:title" content="تواصل معنا | Enterplan" />
        <meta
          property="og:description"
          content="نحن هنا لمساعدتك. تواصل مع فريق الدعم في Enterplan لأي استفسار أو اقتراح حول منصتنا."
        />
        <meta property="og:url" content="https://feasibilitysuite.com/contact" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Enterplan" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="تواصل معنا | Enterplan" />
        <meta
          name="twitter:description"
          content="نحن هنا لمساعدتك. تواصل مع فريق الدعم في Enterplan لأي استفسار أو اقتراح حول منصتنا."
        />
        <meta name="author" content="CoreLogic Systems" />
        <link rel="author" href="https://www.corelogic-system.my/" />
      </Head>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-blue-light/60 via-white to-white border-b border-line py-14 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-72 w-72 rounded-full bg-brand-blue/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-3.5 animate-fade-in-up">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface border border-brand-blue-border shadow-xs px-3.5 py-1 text-[11px] font-medium text-brand-blue">
            <Sparkles className="w-3 h-3" />
            فريق دعم إنتربلان
          </span>

          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-800 tracking-tight">
            تواصل معنا
          </h1>

          <p className="text-sm sm:text-[15px] text-slate-500 max-w-xl leading-relaxed">
            هل لديك أي استفسار أو اقتراح؟ يسعدنا سماع صوتك ومساعدتك في كل ما يخص
            التخطيط لمشروعك عبر منصة Enterplan.
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-12 sm:py-16 bg-canvas/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {/* Contact Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-stretch">
            {/* Primary Contact Form Card */}
            <div className="lg:col-span-3 relative overflow-hidden rounded-2xl border border-brand-blue-border/80 bg-surface p-6 sm:p-7 shadow-[0_8px_30px_-16px_rgba(26,75,230,0.14)] flex flex-col justify-between gap-5 text-right animate-fade-in-up">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 h-36 w-36 -translate-x-1/3 -translate-y-1/3 rounded-full bg-brand-blue-light/80 blur-2xl"
              />

              <div className="relative flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-blue text-white shadow-sm shadow-brand-blue/20 flex items-center justify-center shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="inline-block text-[11px] font-medium text-brand-blue mb-0.5">
                      قناة التواصل الرسمية
                    </span>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-800">
                      أرسل لنا رسالة
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  title="نسخ البريد الإلكتروني"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/80 hover:bg-slate-100/80 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-800 transition-colors"
                >
                  <span dir="ltr" className="font-medium">
                    {SUPPORT_EMAIL}
                  </span>
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </button>
              </div>

              <form
                onSubmit={handleSubmit}
                noValidate
                className="relative space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      الاسم{" "}
                      <span className="text-slate-400 font-normal">
                        (اختياري)
                      </span>
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="اسمك الكامل"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15 transition-all"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-subject"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      الموضوع{" "}
                      <span className="text-slate-400 font-normal">
                        (اختياري)
                      </span>
                    </label>
                    <input
                      id="contact-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="مثال: استفسار، دعم فني، اقتراح..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/15 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    الرسالة <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value)
                      if (error) setError("")
                      if (opened) setOpened(false)
                    }}
                    placeholder="اكتب رسالتك هنا وسنفتح لك تطبيق البريد جاهزاً للإرسال..."
                    className={`w-full rounded-xl border bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition-all resize-y min-h-[110px] ${
                      error
                        ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
                        : "border-slate-200 focus:border-brand-blue focus:ring-brand-blue/15"
                    }`}
                  />
                  {error && (
                    <p className="mt-1.5 text-xs text-red-600">{error}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-blue hover:bg-brand-blue-hover text-white px-5 py-2.5 text-xs sm:text-sm font-medium shadow-xs transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>إرسال الرسالة</span>
                  </button>
                  <span className="text-xs text-slate-400">
                    يفتح تطبيق البريد الإلكتروني لديك فوراً والرسالة جاهزة للإرسال
                  </span>
                </div>

                {opened && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-xl px-3.5 py-2">
                    تم فتح تطبيق البريد الإلكتروني وتجهيز رسالتك — يمكنك الآن الضغط على إرسال داخل البريد.
                  </p>
                )}
              </form>
            </div>

            {/* Headquarters + Info Card */}
            <div
              className="lg:col-span-2 rounded-2xl border border-slate-200/80 bg-surface p-6 sm:p-7 shadow-xs flex flex-col justify-between gap-5 text-right animate-fade-in-up"
              style={{ animationDelay: "80ms" }}
            >
              <div className="space-y-3.5">
                <div className="w-10 h-10 rounded-xl bg-brand-blue-light border border-brand-blue-border text-brand-blue flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="inline-block text-[11px] font-medium text-slate-400 mb-0.5">
                    المقر الرئيسي للشركة
                  </span>
                  <h3 className="text-base font-semibold text-slate-800">
                    ماليزيا، كوالالمبور
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
                    نعمل عن بُعد لخدمة رواد الأعمال والفرق في مختلف المناطق،
                    ويمكنك الوصول إلينا في أي وقت عبر البريد الإلكتروني.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <MessageSquareHeart className="w-4 h-4" />
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  كل رسالة تصلنا يقرأها الفريق مباشرة وتساعدنا في تحسين تجربة
                  إنتربلان.
                </p>
              </div>
            </div>
          </div>

          {/* Help Topics */}
          <div className="space-y-5 animate-fade-in-up" style={{ animationDelay: "140ms" }}>
            <div className="text-center">
              <h2 className="text-lg sm:text-xl font-semibold text-slate-800">
                بماذا يمكننا مساعدتك؟
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                يسعدنا تواصلك معنا في أي من المجالات التالية
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {HELP_TOPICS.map((topic) => {
                const Icon = topic.icon
                return (
                  <div
                    key={topic.title}
                    className="rounded-2xl border border-slate-200/80 bg-surface p-5 text-right hover:border-brand-blue-border hover:shadow-sm transition-all duration-200"
                  >
                    <div className="w-9 h-9 rounded-xl bg-brand-blue-light border border-brand-blue-border text-brand-blue flex items-center justify-center mb-3">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800 mb-1">
                      {topic.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      {topic.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Bottom CTA Banner */}
          <div
            className="rounded-2xl bg-brand-navy text-white px-6 py-7 sm:px-8 sm:py-8 flex flex-col md:flex-row items-center justify-between gap-5 text-center md:text-right shadow-md animate-fade-in-up"
            style={{ animationDelay: "200ms" }}
          >
            <div className="space-y-1">
              <h3 className="text-lg sm:text-xl font-semibold">
                جاهز لبدء التخطيط لمشروعك؟
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                جرّب أدوات Enterplan الآن وحوّل أفكارك إلى خطط تشغيلية وأهداف واضحة.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 shrink-0">
              <Link
                href="/tools"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors"
              >
                <span>استعرض الأدوات</span>
              </Link>
              <Link
                href="/auth/register"
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue hover:bg-brand-blue-hover px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors shadow-xs"
              >
                <span>ابدأ التخطيط الآن</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
