import React from "react"
import Head from "next/head"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  FileText,
  Mail,
  Scale,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import { PublicLayout } from "@/layouts/PublicLayout"
import { SUPPORT_EMAIL } from "@/components/contact/ContactChannels"

const LAST_UPDATED = "ديسمبر 2026"

interface TermsSection {
  id: string
  number: string
  title: string
  paragraphs?: string[]
  bullets?: string[]
  callout?: {
    type: "warning" | "info"
    title: string
    text: string
  }
}

const SECTIONS: TermsSection[] = [
  {
    id: "acceptance",
    number: "01",
    title: "مقدمة وقبول الشروط",
    paragraphs: [
      "مرحباً بك في منصة إنتربلان (Enterplan)، المطوّرة والمُشغَّلة بواسطة CoreLogic Systems. تحكم شروط الخدمة هذه («الشروط») وصولك إلى المنصة واستخدامك لجميع أدواتها وخدماتها وموقعها الإلكتروني.",
      "بإنشاء حساب، أو الانضمام إلى مساحة عمل، أو استخدام أي من أدوات المنصة، فإنك تقرّ بقراءة هذه الشروط وفهمها والموافقة على الالتزام بها، إلى جانب سياسة الخصوصية الخاصة بنا. إذا كنت تستخدم المنصة نيابةً عن شركة أو جهة، فإنك تقرّ بامتلاكك الصلاحية القانونية لإلزام تلك الجهة بهذه الشروط.",
    ],
  },
  {
    id: "services",
    number: "02",
    title: "نطاق الخدمات والأدوات",
    paragraphs: [
      "توفّر إنتربلان بيئة تخطيط استراتيجي ومالي سحابية لرواد الأعمال والشركات وفرق العمل، وتشمل خدماتنا الحالية:",
    ],
    bullets: [
      "أداة دراسة الجدوى الذكية لإعداد التحليلات المالية والسوقية وحساب التدفقات النقدية ونقطة التعادل وتصدير التقارير بصيغة PDF.",
      "أدوات التحليل الاستراتيجي: تحليل SWOT (المصفوفة الرباعية والأهداف الذكية SMART)، وتحليل PEST للبيئة الخارجية، وتحليل قوى بورتر الخمس للبيئة التنافسية.",
      "مساحات العمل التعاونية (Workspaces): تنظيم الأقسام، والخطط التشغيلية، والأهداف، والمهام، وتوزيع الصلاحيات بين أعضاء الفريق.",
      "أدوات التواصل الداخلي داخل مساحة العمل، بما في ذلك المحادثات الفورية والمكالمات الصوتية والمرئية لتسهيل تنسيق الفريق.",
      "قد نقوم بتطوير أو تعديل أو إضافة أدوات وميزات جديدة بشكل دوري لتحسين تجربة المستخدمين.",
    ],
  },
  {
    id: "accounts",
    number: "03",
    title: "الحسابات والمصادقة والأمان",
    paragraphs: [
      "يعتمد تسجيل الدخول في إنتربلان على التحقق من ملكية البريد الإلكتروني عبر رمز تحقق لمرة واحدة (OTP) دون الحاجة إلى كلمات مرور تقليدية.",
    ],
    bullets: [
      "يجب أن يكون عمرك 18 عاماً على الأقل (أو أن تمتلك الأهلية القانونية اللازمة) لإنشاء حساب أو إدارة مساحة عمل.",
      "تلتزم بتقديم بريد إلكتروني صحيح وفعّال يخصك، والحفاظ على سرية بريدك الإلكتروني ورموز التحقق وجلسات الدخول النشطة على أجهزتك.",
      "أنت مسؤول عن جميع الأنشطة التي تتم من خلال حسابك، ويجب إخطارنا فوراً عبر بريد الدعم عند الاشتباه بأي وصول غير مصرح به.",
      "يحق لنا تعليق أو إيقاف أي حساب يثبت انتهاكه لهذه الشروط أو محاولته الإضرار بالمنصة أو بمستخدميها.",
    ],
  },
  {
    id: "workspaces",
    number: "04",
    title: "مساحات العمل والأدوار وملكية عمل الفريق",
    paragraphs: [
      "صُممت إنتربلان للعمل الفردي والجماعي عبر مساحات عمل مستقلة تحكمها أدوار وصلاحيات محددة (مالك، مشرف، عضو، مشاهد):",
    ],
    bullets: [
      "المشاريع والتحليلات والخطط والأهداف والمهام التي تُنشأ داخل مساحة العمل تتبع مساحة العمل ذاتها، بحيث لا يفقد الفريق عمله عند مغادرة أحد الأعضاء أو إزالته.",
      "يتحمل مالك مساحة العمل والمشرفون مسؤولية إدارة دعوات الأعضاء، وتحديد صلاحياتهم ومستويات الرؤية للأقسام والمشاريع.",
      "تلتزم بدعوة الأشخاص المخوّلين فقط، وباحترام سرية البيانات الداخلية لأي مساحة عمل تنضم إليها.",
    ],
  },
  {
    id: "ai-disclaimer",
    number: "05",
    title: "المخرجات المدعومة بالذكاء الاصطناعي وإخلاء المسؤولية",
    paragraphs: [
      "تستخدم بعض أدوات إنتربلان محركات حسابية ونماذج ذكاء اصطناعي لتوليد مسودات دراسات الجدوى، وتحليلات SWOT وPEST وبورتر، والأهداف الذكية، والتوصيات الاستراتيجية بناءً على المدخلات التي تزوّدنا بها.",
    ],
    callout: {
      type: "warning",
      title: "تنبيه مهم حول الطبيعة الاسترشادية للنتائج",
      text: "جميع التقارير والتوقعات المالية والتحليلات المُولَّدة عبر المنصة هي أدوات مساعدة للتخطيط واتخاذ القرار فقط، ولا تُعد استشارة مالية أو استثمارية أو محاسبية أو قانونية ملزمة. تقع على عاتقك وحدك مسؤولية مراجعة دقة المدخلات والافتراضات والنتائج قبل الاعتماد عليها أو تقديمها للبنوك أو المستثمرين أو أي جهة أخرى.",
    },
  },
  {
    id: "acceptable-use",
    number: "06",
    title: "الاستخدام المقبول والمحظورات",
    paragraphs: [
      "تتعهد باستخدام المنصة لأغراض مشروعة فقط، ويُحظر عليك القيام بأي مما يلي:",
    ],
    bullets: [
      "محاولة اختراق المنصة، أو تجاوز ضوابط الصلاحيات والأمان، أو الوصول إلى بيانات ومساحات عمل لا تملك صلاحية الاطلاع عليها.",
      "إرسال طلبات آلية مفرطة (Scraping أو Abuse) أو استغلال ميزات الذكاء الاصطناعي أو البريد الإلكتروني لإغراق الخدمة أو الإضرار بتوفرها.",
      "استخدام المحادثات أو المكالمات أو نماذج الإدخال لنشر محتوى غير قانوني أو مسيء أو ينتهك حقوق الملكية الفكرية أو خصوصية الآخرين.",
      "إعادة بيع الخدمة أو نسخ شيفرتها البرمجية أو إجراء هندسة عكسية لأي جزء منها دون إذن كتابي مسبق.",
    ],
  },
  {
    id: "ip",
    number: "07",
    title: "حقوق الملكية الفكرية",
    paragraphs: [
      "تبقى جميع الحقوق المتعلقة بمنصة إنتربلان — بما في ذلك الشيفرة البرمجية، والتصميم، والهوية البصرية، والنماذج التحليلية، والعلامات التجارية — ملكاً حصرياً لـ Enterplan وCoreLogic Systems.",
      "في المقابل، تحتفظ أنت (أو مساحة عملك) بالملكية الكاملة لجميع البيانات والمدخلات والمشاريع والخطط والتقارير التي تنشئها على المنصة. وتمنحنا فقط ترخيصاً تقنياً محدوداً لاستضافة هذا المحتوى ومعالجته وعرضه وتصديره بالقدر اللازم لتقديم الخدمة لك.",
    ],
  },
  {
    id: "plans",
    number: "08",
    title: "الباقات وحدود الاستخدام",
    paragraphs: [
      "تتيح المنصة حالياً استخدام أدواتها وفق السياسة المعلنة داخل المنصة. نحتفظ بالحق في تقديم باقات اشتراك مدفوعة أو ميزات متقدمة أو تطبيق حدود استخدام عادلة مستقبلاً.",
      "في حال تطبيق أي رسوم أو قيود جوهرية على الميزات المتاحة حالياً، سنقوم بإشعار المستخدمين مسبقاً وبشكل واضح قبل سريان التغيير.",
    ],
  },
  {
    id: "availability",
    number: "09",
    title: "توفر الخدمة وتحديد المسؤولية",
    paragraphs: [
      "تُقدَّم المنصة «كما هي» و«حسب توفرها». نسعى باستمرار لتوفير خدمة مستقرة وآمنة، إلا أننا لا نضمن خلو المنصة تماماً من الانقطاعات المؤقتة أو أعمال الصيانة أو أعطال مزودي البنية التحتية الخارجيين.",
      "إلى أقصى حد يسمح به القانون المعمول به، لا تتحمل إنتربلان أو CoreLogic Systems أي مسؤولية عن الأضرار غير المباشرة أو التبعية، أو خسارة الأرباح أو الفرص التجارية الناتجة عن استخدام المنصة أو الاعتماد على المخرجات التحليلية أو المالية المُولَّدة فيها.",
    ],
  },
  {
    id: "termination",
    number: "10",
    title: "إنهاء الاستخدام وتعديل الشروط",
    paragraphs: [
      "يمكنك التوقف عن استخدام المنصة أو حذف حسابك في أي وقت من إعدادات حسابك أو عبر التواصل معنا.",
      "قد نقوم بتحديث هذه الشروط من وقت لآخر لتعكس التطورات التقنية أو القانونية أو التنظيمية، وسيُشار دائماً إلى تاريخ «آخر تحديث» في أعلى هذه الصفحة. استمرارك في استخدام المنصة بعد نشر التحديثات يُعد موافقةً على الشروط المعدّلة.",
    ],
  },
  {
    id: "law",
    number: "11",
    title: "القانون المعمول به والتواصل",
    paragraphs: [
      "تخضع هذه الشروط وتُفسَّر وفقاً للقوانين المعمول بها في مقر الشركة الرئيسي (كوالالمبور، ماليزيا)، مع مراعاة قواعد حماية المستهلك الإلزامية في بلد إقامتك حيثما ينطبق ذلك.",
      "إذا كانت لديك أي أسئلة أو استفسارات حول شروط الخدمة، يسعدنا تواصلك معنا عبر صفحة التواصل الرسمية أو البريد الإلكتروني الموضح أدناه.",
    ],
  },
]

export default function TermsOfService() {
  return (
    <PublicLayout>
      <Head>
        <title>شروط الخدمة | Enterplan</title>
        <meta
          name="description"
          content="اطّلع على شروط الخدمة الخاصة بمنصة إنتربلان (Enterplan) لاستخدام أدوات دراسة الجدوى والتحليل الاستراتيجي ومساحات العمل."
        />
        <link rel="canonical" href="https://feasibilitysuite.com/terms" />
        <meta property="og:title" content="شروط الخدمة | Enterplan" />
        <meta
          property="og:description"
          content="شروط وأحكام استخدام منصة إنتربلان (Enterplan) للتخطيط الاستراتيجي ودراسات الجدوى."
        />
        <meta property="og:url" content="https://feasibilitysuite.com/terms" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Enterplan" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="شروط الخدمة | Enterplan" />
        <meta
          name="twitter:description"
          content="شروط وأحكام استخدام منصة إنتربلان (Enterplan) للتخطيط الاستراتيجي ودراسات الجدوى."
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
            <Scale className="w-3.5 h-3.5" />
            الوثائق القانونية • إنتربلان
          </span>

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            شروط الخدمة
          </h1>

          <p className="text-sm sm:text-[15px] text-slate-500 max-w-2xl leading-relaxed">
            توضح هذه الوثيقة القواعد والحقوق والالتزامات التي تنظم استخدامك لمنصة
            Enterplan وأدواتها التحليلية ومساحات العمل التعاونية.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100/90 border border-slate-200/80 px-3 py-1.5 text-slate-600">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              آخر تحديث: {LAST_UPDATED}
            </span>
            <Link
              href="/privacy"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-brand-blue-border/80 hover:bg-brand-blue-light/50 px-3 py-1.5 text-brand-blue font-medium transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>اقرأ سياسة الخصوصية</span>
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
                  فهرس الشروط
                </h2>
                <nav aria-label="فهرس شروط الخدمة" className="space-y-1">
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

              <div className="rounded-2xl border border-slate-200/80 bg-surface p-5 shadow-xs text-right space-y-2.5">
                <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm">
                  <Building2 className="w-4 h-4 text-brand-blue shrink-0" />
                  <span>الجهة المشغّلة</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  منصة Enterplan مطوّرة ومُشغَّلة بواسطة{" "}
                  <span className="font-medium text-slate-700">
                    CoreLogic Systems
                  </span>{" "}
                  — كوالالمبور، ماليزيا.
                </p>
              </div>
            </aside>

            {/* Legal Clauses */}
            <div className="lg:col-span-8 space-y-5 text-right">
              {/* Quick Summary Banner */}
              <div className="rounded-2xl border border-brand-blue-border/80 bg-brand-blue-light/40 p-5 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-brand-blue text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-slate-800">
                    ملخص سريع لأهم النقاط
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    بيانات مشاريعك وخططك ملكٌ لك ولمساحة عملك. مخرجات الذكاء
                    الاصطناعي والدراسات المالية هي أدوات استرشادية لمساعدتك في
                    التخطيط ويجب مراجعتها قبل اتخاذ قرارات استثمارية أو مالية.
                  </p>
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
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {section.callout && (
                    <div
                      className={`mt-2 rounded-xl border p-4 flex items-start gap-3 ${
                        section.callout.type === "warning"
                          ? "bg-amber-50/80 border-amber-200/90 text-amber-950"
                          : "bg-brand-blue-light/50 border-brand-blue-border text-slate-800"
                      }`}
                    >
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          section.callout.type === "warning"
                            ? "text-amber-600"
                            : "text-brand-blue"
                        }`}
                      />
                      <div className="space-y-1">
                        <h3 className="text-xs sm:text-sm font-semibold">
                          {section.callout.title}
                        </h3>
                        <p className="text-xs sm:text-sm leading-relaxed opacity-90">
                          {section.callout.text}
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
                    هل لديك استفسار حول شروط الخدمة؟
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    تواصل مع فريقنا مباشرة عبر صفحة التواصل أو على البريد{" "}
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
