import React from "react"
import Head from "next/head"
import Link from "next/link"
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  FileText,
  Lock,
  Mail,
  Scale,
  ShieldCheck,
} from "lucide-react"
import { PublicLayout } from "@/layouts/PublicLayout"
import { SUPPORT_EMAIL } from "@/components/contact/ContactChannels"

const LAST_UPDATED = "ديسمبر 2026"

interface PrivacySection {
  id: string
  number: string
  title: string
  paragraphs?: string[]
  bullets?: { label?: string; text: string }[]
  highlight?: {
    title: string
    text: string
  }
}

const SECTIONS: PrivacySection[] = [
  {
    id: "overview",
    number: "01",
    title: "مقدمة والتزامنا بخصوصيتك",
    paragraphs: [
      "في منصة إنتربلان (Enterplan)، المطوّرة والمُشغَّلة بواسطة CoreLogic Systems، نضع خصوصية بياناتك وخطط مشاريعك في مقدمة أولوياتنا. توضح سياسة الخصوصية هذه أنواع البيانات التي نجمعها عند استخدامك للمنصة، وكيفية استخدامها وحمايتها، والحقوق التي تتمتع بها تجاهها.",
      "باستخدامك لمنصة إنتربلان، فإنك توافق على جمع ومعالجة بياناتك وفقاً لما هو موضح في هذه السياسة.",
    ],
  },
  {
    id: "data-collected",
    number: "02",
    title: "البيانات التي نجمعها",
    paragraphs: [
      "نجمع فقط البيانات اللازمة لتشغيل المنصة وتقديم أدوات التخطيط والتعاون بأفضل جودة:",
    ],
    bullets: [
      {
        label: "بيانات الحساب والمصادقة:",
        text: "الاسم، البريد الإلكتروني، وحالة التحقق. عند تسجيل الدخول عبر رمز التحقق (OTP)، نحتفظ مؤقتاً بنسخة مشفّرة من الرمز وبعنوان IP للحد من محاولات الوصول غير المصرح بها.",
      },
      {
        label: "بيانات مساحات العمل والمشاريع:",
        text: "اسم مساحة العمل وقطاعها، الأقسام، دعوات الأعضاء وأدوارهم، مدخلات ومخرجات دراسات الجدوى، تحليلات SWOT وPEST وقوى بورتر الخمس، الخطط التشغيلية، الأهداف، والمهام.",
      },
      {
        label: "بيانات التواصل الداخلي للفريق:",
        text: "رسائل المحادثات داخل مساحة العمل، حالة التواجد (متصل / غير متصل)، وبيانات جلسات المكالمات الصوتية والمرئية (مثل وقت البدء والانتهاء والنوع).",
      },
      {
        label: "الملاحظات والتقييمات:",
        text: "التقييمات والاقتراحات التي تختار إرسالها لتحسين المنصة.",
      },
      {
        label: "بيانات تقنية وتحليلات الأداء:",
        text: "معلومات تقنية أساسية عن المتصفح والجهاز وسجلات الأخطاء، بالإضافة إلى تحليلات استخدام مجمّعة عبر Microsoft Clarity لتحسين واجهة المستخدم مع إخفاء الحقول الحساسة.",
      },
    ],
  },
  {
    id: "how-we-use",
    number: "03",
    title: "كيف نستخدم بياناتك",
    paragraphs: ["نستخدم البيانات التي نجمعها للأغراض المحددة التالية فقط:"],
    bullets: [
      {
        text: "إنشاء حسابك وإدارة جلساتك بأمان وإرسال رموز التحقق (OTP) ودعوات مساحات العمل عبر البريد الإلكتروني.",
      },
      {
        text: "تشغيل أدوات التحليل الاستراتيجي ودراسات الجدوى وحفظ تقاريرك وتمكينك من تعديلها وتصديرها بصيغة PDF.",
      },
      {
        text: "تمكين التعاون بين أعضاء فريقك داخل مساحة العمل عبر الأقسام، الخطط، الأهداف، المهام، المحادثات، والمكالمات.",
      },
      {
        text: "حماية المنصة من الاستخدام المسيء أو محاولات الاختراق والحفاظ على استقرار الخوادم.",
      },
      {
        text: "فهم أنماط الاستخدام العامة لمعالجة الأعطال وتطوير ميزات جديدة تلبّي احتياجات المستخدمين.",
      },
    ],
  },
  {
    id: "third-parties",
    number: "04",
    title: "الذكاء الاصطناعي ومزودو الخدمة الخارجيون",
    paragraphs: [
      "لتقديم خدمات المنصة بكفاءة، نعتمد على مزودي بنية تحتية موثوقين يعالجون البيانات بالقدر اللازم لتنفيذ الخدمة فقط:",
    ],
    bullets: [
      {
        label: "معالجة الذكاء الاصطناعي (مثل OpenAI API):",
        text: "عند استخدامك لميزة التوليد التلقائي في دراسة الجدوى أو SWOT أو PEST أو بورتر أو صياغة الأهداف الذكية، تُرسل مدخلات التحليل التي كتبتها إلى مزود الذكاء الاصطناعي عبر اتصال مشفّر لتوليد النتائج وإعادتها إليك.",
      },
      {
        label: "المكالمات الصوتية والمرئية (LiveKit):",
        text: "لإنشاء وإدارة غرف المكالمات الفورية بين أعضاء مساحة العمل.",
      },
      {
        label: "الاستضافة وقواعد البيانات وخدمات البريد:",
        text: "لحفظ بيانات المنصة سحابياً وإرسال رسائل التحقق ودعوات الفرق.",
      },
      {
        label: "تحليلات تجربة الاستخدام (Microsoft Clarity):",
        text: "لقياس سهولة الاستخدام واكتشاف المشكلات البصرية في الصفحات، مع تطبيق قواعد إخفاء النصوص والبيانات الحساسة.",
      },
    ],
    highlight: {
      title: "التزام صريح بعدم بيع بياناتك",
      text: "نحن لا نبيع أو نؤجّر بياناتك الشخصية أو دراسات جدوى مشاريعك أو خطط شركتك لأي طرف ثالث أو شبكات إعلانية تحت أي ظرف.",
    },
  },
  {
    id: "workspace-sharing",
    number: "05",
    title: "مشاركة البيانات داخل مساحة العمل",
    paragraphs: [
      "عند عملك ضمن مساحة عمل مشتركة، يمكن لأعضاء المساحة والمشرفين الاطلاع على التحليلات والخطط والمهام والأقسام وفق إعدادات الرؤية والصلاحيات المُطبَّقة (مثل الرؤية على مستوى القسم أو الصلاحيات المقيّدة).",
      "يتحكم مالك مساحة العمل والمشرفون في إدارة الأعضاء وصلاحيات الوصول داخل مساحتهم.",
    ],
  },
  {
    id: "security",
    number: "06",
    title: "أمن المعلومات وحماية البيانات",
    paragraphs: [
      "نطبّق إجراءات تقنية وتنظيمية لحماية بياناتك من الوصول غير المصرح به أو التعديل أو الفقدان، ومن أبرزها:",
    ],
    bullets: [
      {
        text: "تشفير جميع الاتصالات بين متصفحك وخوادم المنصة وقواعد البيانات باستخدام بروتوكول HTTPS/TLS.",
      },
      {
        text: "تخزين رموز التحقق (OTP) بصيغة مشفّرة أحادية الاتجاه (HMAC-SHA256) مع تحديد مدة صلاحية قصيرة وعدد محاولات محدود.",
      },
      {
        text: "اعتماد نظام صلاحيات دقيق (RBAC) يعزل بيانات كل مساحة عمل وأقسامها ومشاريعها عن المساحات الأخرى.",
      },
      {
        text: "تسجيل العمليات الإدارية الحساسة في سجل تدقيق (Audit Log) لمراجعة الأمان.",
      },
    ],
  },
  {
    id: "retention",
    number: "07",
    title: "الاحتفاظ بالبيانات وحذفها",
    paragraphs: [
      "نحتفظ ببيانات حسابك ومساحة عملك طوال فترة نشاط حسابك لتتمكن من الرجوع إلى تحليلاتك وخططك في أي وقت.",
      "يتم إبطال رموز التحقق المؤقتة فور استخدامها أو انتهاء صلاحيتها. وعند طلب حذف حسابك، نقوم بحذف بياناتك الشخصية المرتبطة بالحساب خلال مدة معقولة، باستثناء ما يلزم الاحتفاظ به مؤقتاً للامتثال القانوني أو لحفظ سجلات الأمان.",
    ],
  },
  {
    id: "cookies",
    number: "08",
    title: "ملفات تعريف الارتباط والتخزين المحلي",
    paragraphs: [
      "نستخدم ملفات تعريف الارتباط (Cookies) والتخزين المحلي للمتصفح (Local Storage) من أجل:",
    ],
    bullets: [
      {
        text: "إبقاء جلستك مفتوحة بأمان وحفظ مساحة العمل النشطة التي تعمل عليها.",
      },
      {
        text: "حفظ مسودات العمل المؤقتة وتفضيلات الواجهة حتى لا تفقد بياناتك عند تحديث الصفحة.",
      },
      {
        text: "تحليل أداء الصفحات وتحسين تجربة التصفح عبر أدوات التحليل المعتمدة في بيئة الإنتاج فقط.",
      },
    ],
  },
  {
    id: "rights",
    number: "09",
    title: "حقوقك تجاه بياناتك",
    paragraphs: ["تتمتع بالحقوق التالية فيما يتعلق ببياناتك الشخصية على إنتربلان:"],
    bullets: [
      {
        label: "الوصول والتعديل:",
        text: "الاطلاع على بيانات حسابك ومشاريعك وتحديثها في أي وقت من داخل المنصة.",
      },
      {
        label: "تصدير المحتوى:",
        text: "تنزيل تقارير دراسات الجدوى والتحليلات الاستراتيجية بصيغة PDF للاحتفاظ بنسختك الخاصة.",
      },
      {
        label: "الحذف:",
        text: "حذف تحليلاتك ومشاريعك أو طلب حذف حسابك وبياناتك الشخصية بالكامل.",
      },
      {
        label: "الاستفسار والاعتراض:",
        text: "التواصل معنا للاستفسار عن أي جانب يتعلق بخصوصية بياناتك أو طلب توضيح حول كيفية معالجتها.",
      },
    ],
  },
  {
    id: "updates",
    number: "10",
    title: "التحديثات والتواصل معنا",
    paragraphs: [
      "قد نقوم بتحديث سياسة الخصوصية هذه عند إضافة ميزات جديدة أو تغيّر المتطلبات التنظيمية، وسنوضح دائماً تاريخ آخر تحديث في أعلى الصفحة.",
      "لأي استفسار أو طلب متعلق بالخصوصية أو حذف البيانات، يمكنك التواصل معنا مباشرة عبر صفحة «تواصل معنا» أو البريد الإلكتروني الرسمي.",
    ],
  },
]

export default function PrivacyPolicy() {
  return (
    <PublicLayout>
      <Head>
        <title>سياسة الخصوصية | Enterplan</title>
        <meta
          name="description"
          content="تعرّف على كيفية جمع واستخدام وحماية بياناتك وخطط مشاريعك في منصة إنتربلان (Enterplan)."
        />
        <link rel="canonical" href="https://feasibilitysuite.com/privacy" />
        <meta property="og:title" content="سياسة الخصوصية | Enterplan" />
        <meta
          property="og:description"
          content="كيف تحمي منصة إنتربلان (Enterplan) خصوصية بياناتك ومشاريعك ومساحات عملك."
        />
        <meta property="og:url" content="https://feasibilitysuite.com/privacy" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Enterplan" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="سياسة الخصوصية | Enterplan" />
        <meta
          name="twitter:description"
          content="كيف تحمي منصة إنتربلان (Enterplan) خصوصية بياناتك ومشاريعك ومساحات عملك."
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

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-3.5 animate-fade-in-up">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface border border-brand-blue-border shadow-xs px-3.5 py-1 text-[11px] font-medium text-brand-blue">
            <ShieldCheck className="w-3.5 h-3.5" />
            الوثائق القانونية • إنتربلان
          </span>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            سياسة الخصوصية
          </h1>

          <p className="text-sm sm:text-[15px] text-slate-500 max-w-2xl leading-relaxed">
            نلتزم بالشفافية الكاملة حول البيانات التي نجمعها وكيفية حمايتها
            واستخدامها لتشغيل أدوات Enterplan ومساحات عملك بأمان.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100/90 border border-slate-200/80 px-3 py-1.5 text-slate-600">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              آخر تحديث: {LAST_UPDATED}
            </span>
            <Link
              href="/terms"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-brand-blue-border/80 hover:bg-brand-blue-light/50 px-3 py-1.5 text-brand-blue font-medium transition-colors"
            >
              <Scale className="w-3.5 h-3.5" />
              <span>اقرأ شروط الخدمة</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <section className="py-12 sm:py-16 bg-canvas/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Sticky Table of Contents */}
            <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-2xl border border-slate-200/80 bg-surface p-5 shadow-xs text-right">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  محتويات السياسة
                </h2>
                <nav aria-label="فهرس سياسة الخصوصية" className="space-y-1">
                  {SECTIONS.map((section) => (
                    <a
                      key={section.id}
                      href={`#${section.id}`}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-[13px] text-slate-600 hover:bg-brand-blue-light/60 hover:text-brand-blue transition-colors"
                    >
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {section.number}
                      </span>
                      <span className="leading-snug">{section.title}</span>
                    </a>
                  ))}
                </nav>
              </div>

              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-5 text-right space-y-2">
                <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
                  <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>بيانات مشاريعك لك وحدك</span>
                </div>
                <p className="text-xs text-emerald-800/90 leading-relaxed">
                  لا نبيع بياناتك الشخصية أو خطط أعمالك لأي طرف ثالث، ونعزل كل
                  مساحة عمل بصلاحيات وصول محكمة.
                </p>
              </div>
            </aside>

            {/* Privacy Clauses */}
            <div className="lg:col-span-8 space-y-5 text-right">
              {/* Quick Highlights */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-brand-blue-border/80 bg-brand-blue-light/40 p-4 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-brand-blue text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Database className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-xs sm:text-sm font-semibold text-slate-800">
                      حد أدنى من البيانات
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      نجمع فقط ما يلزم لتشغيل أدوات التخطيط وتعاون فريقك دون
                      معلومات زائدة.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-brand-blue-border/80 bg-brand-blue-light/40 p-4 flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-brand-blue text-white flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-xs sm:text-sm font-semibold text-slate-800">
                      تحكّم كامل ببياناتك
                    </h2>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      يمكنك تعديل بياناتك وتصدير تقاريرك أو طلب حذف حسابك في أي
                      وقت.
                    </p>
                  </div>
                </div>
              </div>

              {SECTIONS.map((section) => (
                <article
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-surface p-6 sm:p-7 shadow-xs space-y-3.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-brand-blue-light border border-brand-blue-border text-brand-blue text-xs font-bold font-mono shrink-0">
                      {section.number}
                    </span>
                    <h2 className="text-base sm:text-lg font-semibold text-slate-800">
                      {section.title}
                    </h2>
                  </div>

                  {section.paragraphs?.map((paragraph, idx) => (
                    <p
                      key={idx}
                      className="text-sm text-slate-600 leading-relaxed"
                    >
                      {paragraph}
                    </p>
                  ))}

                  {section.bullets && (
                    <ul className="space-y-2.5 pt-1">
                      {section.bullets.map((bullet, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-slate-600 leading-relaxed"
                        >
                          <CheckCircle2 className="w-4 h-4 text-brand-blue shrink-0 mt-1" />
                          <span>
                            {bullet.label && (
                              <strong className="font-semibold text-slate-800 ml-1">
                                {bullet.label}
                              </strong>
                            )}
                            {bullet.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {section.highlight && (
                    <div className="mt-2 rounded-xl border border-emerald-200/90 bg-emerald-50/80 p-4 flex items-start gap-3 text-emerald-950">
                      <Lock className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <h3 className="text-xs sm:text-sm font-semibold">
                          {section.highlight.title}
                        </h3>
                        <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                          {section.highlight.text}
                        </p>
                      </div>
                    </div>
                  )}
                </article>
              ))}

              {/* Bottom Contact Card */}
              <div className="rounded-2xl bg-brand-navy text-white p-6 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-semibold">
                    هل لديك سؤال أو طلب يتعلق بخصوصية بياناتك؟
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    راسلنا عبر صفحة التواصل أو مباشرة على البريد الرسمي{" "}
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      dir="ltr"
                      className="text-white underline hover:text-sky-200"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                </div>
                <Link
                  href="/contact"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-blue hover:bg-brand-blue-hover px-4 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors shrink-0"
                >
                  <Mail className="w-4 h-4" />
                  <span>تواصل معنا</span>
                  <ArrowLeft className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
