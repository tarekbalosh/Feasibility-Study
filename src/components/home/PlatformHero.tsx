import React from "react"
import Link from "next/link"
import { ArrowLeft, CheckCircle2, FileDown, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { StartWorkspaceButton } from "@/components/workspace/StartWorkspaceButton"
import { EnterplanMark } from "@/components/brand/EnterplanLogo"

const HERO_METRICS = [
  {
    value: "~3 دقائق",
    label: "متوسط وقت التحليل",
    accent: "text-ink",
  },
  {
    value: "تحليل شامل",
    label: "رؤية استراتيجية متكاملة",
    accent: "text-brand-blue",
  },
  {
    value: "مجاناً",
    label: "ابدأ بدون بطاقة",
    accent: "text-success",
  },
] as const

const SWOT_PREVIEW = [
  {
    code: "S",
    title: "نقاط القوة",
    dotClass: "bg-success",
    badgeClass: "bg-success-light text-emerald-700 border-emerald-200",
    items: [
      "فريق مؤسس بخبرة تقنية عالية",
      "تكلفة تشغيل منخفضة وقابلة للتوسع",
    ],
  },
  {
    code: "W",
    title: "نقاط الضعف",
    dotClass: "bg-warning",
    badgeClass: "bg-warning-light text-amber-700 border-amber-200",
    items: [
      "وعي محدود بالعلامة في البداية",
      "الاعتماد على قناة تسويق واحدة",
    ],
  },
  {
    code: "O",
    title: "الفرص",
    dotClass: "bg-brand-blue",
    badgeClass: "bg-brand-blue-light text-brand-blue border-brand-blue-border",
    items: [
      "نمو الطلب الرقمي بنسبة 28% سنوياً",
      "شراكات B2B مع المنشآت الناشئة",
    ],
  },
  {
    code: "T",
    title: "التهديدات",
    dotClass: "bg-danger",
    badgeClass: "bg-danger-light text-red-700 border-red-200",
    items: [
      "دخول منافسين بأسعار منخفضة",
      "تغيّر سياسات وتكاليف الإعلانات",
    ],
  },
] as const

export const PlatformHero: React.FC = () => {
  return (
    <section className="relative overflow-hidden pt-24 pb-20 lg:pt-32 lg:pb-28 bg-canvas">
      {/* Subtle architectural grid echoing the Enterplan doorway mark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.45]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #E2E6ED 1px, transparent 1px), linear-gradient(to bottom, #E2E6ED 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage:
            "radial-gradient(ellipse 80% 70% at 50% 25%, #000 40%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 70% at 50% 25%, #000 40%, transparent 100%)",
        }}
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* المحتوى النصي */}
          <div className="lg:col-span-6 flex flex-col items-start gap-7 text-right">
            <span className="badge-brand px-3 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              منصة أدوات رقمية لرواد الأعمال
            </span>

            <h1 className="text-3xl/[1.55] sm:text-4xl/[1.5] lg:text-5xl/[1.45] font-bold text-ink tracking-[-0.02em] py-1">
              كل ما تحتاجه لتخطيط مشروعك، في{" "}
              <span className="text-brand-blue">منصة واحدة</span>.
            </h1>

            <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-xl">
              تحليل استراتيجي ذكي، خطط تشغيلية، ومؤشرات واضحة — حوّل فكرة مشروعك
              إلى قرارات مدروسة وخطوات عملية خلال دقائق، بلا تعقيد ولا مكاتب
              استشارية.
            </p>

            <div className="flex flex-col sm:flex-row gap-3.5 w-full sm:w-auto">
              {/* الإجراء الأساسي: إنشاء مساحة العمل — بوابة كل الأدوات */}
              <StartWorkspaceButton
                icon={<ArrowLeft className="w-4 h-4 shrink-0" />}
                className="btn-primary w-full sm:w-auto text-sm sm:text-base px-7 py-3"
              >
                ابدأ التخطيط الآن
              </StartWorkspaceButton>
              <Link href="#tools" passHref>
                <Button
                  variant="secondary"
                  className="w-full sm:w-auto text-sm sm:text-base px-7 py-3"
                >
                  <span>استعرض الأدوات</span>
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                </Button>
              </Link>
            </div>

            {/* مؤشرات القيمة */}
            <div className="grid grid-cols-3 gap-4 sm:gap-6 pt-3 w-full max-w-lg border-t border-line">
              {HERO_METRICS.map((metric) => (
                <div key={metric.label} className="flex flex-col gap-0.5 pt-1">
                  <span
                    className={`text-lg sm:text-xl font-bold tracking-[-0.01em] tabular-nums ${metric.accent}`}
                  >
                    {metric.value}
                  </span>
                  <span className="text-xs font-medium text-ink-secondary leading-snug">
                    {metric.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* لوحة بصرية — معاينة حيّة لمخرجات تحليل SWOT */}
          <div className="lg:col-span-6 relative flex justify-center lg:justify-end">
            <div className="w-full max-w-xl bg-surface border border-line rounded-xl shadow-lg p-6 sm:p-7 flex flex-col gap-5">
              {/* ترويسة المعاينة */}
              <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <EnterplanMark size={22} aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold text-ink tracking-[-0.01em] truncate">
                      مخرجات تحليل SWOT الذكي
                    </span>
                    <span className="block text-[11px] font-medium text-ink-muted truncate">
                      مثال حيّ: منصة تجارة إلكترونية ناشئة
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-blue bg-brand-blue-light border border-brand-blue-border px-2.5 py-1 rounded-md shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-blue" />
                  معاينة فورية
                </span>
              </div>

              {/* مصفوفة SWOT المصغّرة 2×2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SWOT_PREVIEW.map((quadrant) => (
                  <div
                    key={quadrant.code}
                    className="rounded-lg border border-line bg-canvas/70 p-3.5 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${quadrant.dotClass}`}
                        />
                        {quadrant.title}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${quadrant.badgeClass}`}
                      >
                        {quadrant.code}
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {quadrant.items.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-secondary"
                        >
                          <span className="mt-1.5 w-1 h-1 rounded-full bg-line-strong shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* تذييل المعاينة — ملخص الاستراتيجيات والتصدير */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-line bg-surface-subtle/60 -mx-6 sm:-mx-7 -mb-6 sm:-mb-7 px-6 sm:px-7 py-3.5 rounded-b-xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                  <span>4 استراتيجيات و12 مهمة قابلة للتنفيذ</span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary">
                  <FileDown className="w-3.5 h-3.5 text-brand-blue" />
                  تقرير PDF جاهز
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default PlatformHero
