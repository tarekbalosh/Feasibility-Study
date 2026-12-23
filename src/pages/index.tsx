import React from "react"
import Head from "next/head"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { PublicLayout } from "@/layouts/PublicLayout"
import { Button } from "@/components/ui/Button"
import { ToolsGrid } from "@/components/tools/ToolsGrid"
import { PlatformHero } from "@/components/home/PlatformHero"
import { PlatformFeatures } from "@/components/home/PlatformFeatures"
import { AboutSection } from "@/components/home/AboutSection"
import { ContactSection } from "@/components/home/ContactSection"
import { getAvailableTools, getFeaturedTools } from "@/config/tools.registry"
import { useEnabledTools } from "@/hooks/useEnabledTools"
import { StartWorkspaceButton } from "@/components/workspace/StartWorkspaceButton"

/**
 * الصفحة الرئيسية للمنصة.
 * شبكة البطاقات تُقرأ من سجلّ الأدوات (src/config/tools.registry.ts)
 * فإضافة أداة جديدة إلى الصفحة لا تتطلب أي تعديل هنا.
 */
export default function Home() {
  const { tools: enabledToolsFromApi, isToolEnabled, isFetched } = useEnabledTools()
  const featuredTools = getFeaturedTools()
  const comingSoonSlugs = new Set(
    enabledToolsFromApi.filter((t) => t.comingSoon).map((t) => t.slug)
  )
  const activeEnabledTools = getAvailableTools().filter(
    (t) => isToolEnabled(t.slug) && !comingSoonSlugs.has(t.slug)
  )
  const showCatalogButton = isFetched && activeEnabledTools.length > 1

  return (
    <PublicLayout>
      <Head>
        <title>Enterplan | منصة أدوات تخطيط المشاريع الذكية</title>
        <meta name="description" content="منصة أدوات رقمية لرواد الأعمال: دراسة جدوى احترافية، تحليل SWOT استراتيجي، وحاسبات مالية — بدقة عالية وخلال دقائق." />
        <link rel="canonical" href="https://feasibilitysuite.com/" />
        <meta property="og:title" content="Enterplan | منصة أدوات تخطيط المشاريع الذكية" />
        <meta property="og:description" content="منصة أدوات رقمية لرواد الأعمال: دراسة جدوى احترافية، تحليل SWOT استراتيجي، وحاسبات مالية — بدقة عالية وخلال دقائق." />
        <meta property="og:url" content="https://feasibilitysuite.com/" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Enterplan" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Enterplan | منصة أدوات تخطيط المشاريع الذكية" />
        <meta name="twitter:description" content="منصة أدوات رقمية لرواد الأعمال: دراسة جدوى احترافية، تحليل SWOT استراتيجي، وحاسبات مالية — بدقة عالية وخلال دقائق." />
        <meta name="author" content="CoreLogic Systems" />
        <link rel="author" href="https://www.corelogic-system.my/" />
      </Head>

      <PlatformHero />

      {/* شبكة الأدوات */}
      <section
        id="tools"
        className="py-20 bg-slate-50 border-y border-slate-200 scroll-mt-16"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14 flex flex-col gap-4">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              أدوات المنصة
            </span>
            <h2 className="text-3xl font-bold text-slate-900">
              اختر الأداة التي تحتاجها الآن
            </h2>
            <p className="text-slate-600">
              كل أداة مستقلة بذاتها وتعمل داخل مساحة عملك — ابدأ بالتي تجيب عن
              سؤالك الحالي، وانتقل لغيرها متى احتجت.
            </p>
          </div>

          <ToolsGrid tools={featuredTools} columns={3} />

          {showCatalogButton && (
            <div className="flex justify-center mt-12">
              <Link href="/tools" passHref>
                <Button
                  variant="secondary"
                  className="px-6 py-2.5 gap-1.5"
                >
                  استعرض كتالوج الأدوات كاملاً
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          )}
        </div>
      </section>

      <PlatformFeatures />
      <AboutSection />
      <ContactSection />

      {/* CTA */}
      <section className="py-20 sm:py-24 bg-brand-navy text-white relative overflow-hidden">
        {/* شبكة خفيفة تتلاشى تدريجيًا عند الحواف */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #FFFFFF 1px, transparent 1px), linear-gradient(to bottom, #FFFFFF 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse at center, black 35%, transparent 80%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at center, black 35%, transparent 80%)",
          }}
        />
        {/* توهج أزرق ناعم خلف العنوان */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_50%,rgba(26,75,230,0.22),transparent_70%)]"
        />

        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-10 flex flex-col items-center gap-5">
          <h2 className="text-2xl sm:text-4xl font-semibold text-white tracking-[-0.01em] leading-snug">
            جاهز لإطلاق فكرة مشروعك القادم؟
          </h2>
          <p className="text-[#D1DAE8] max-w-lg text-sm sm:text-base leading-relaxed">
            أنشئ مساحة عملك مجاناً في أقل من دقيقة، وافتح بها كل أدوات
            المنصة — بمفردك أو مع فريقك.
          </p>
          <div className="flex flex-col items-center gap-3 pt-2">
            <StartWorkspaceButton
              icon={<ArrowLeft className="w-4 h-4 shrink-0" />}
              className="btn-primary px-8 py-3 text-sm sm:text-base shadow-lg shadow-brand-blue/30 hover:shadow-xl hover:shadow-brand-blue/40 hover:-translate-y-0.5 transition-all duration-200"
            >
              ابدأ التخطيط الآن
            </StartWorkspaceButton>
            <span className="text-xs text-[#B4C0D4]">
              مجاني للبدء · بدون بطاقة ائتمان
            </span>
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
