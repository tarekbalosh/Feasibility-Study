import React from "react"
import { PublicLayout } from "@/layouts/PublicLayout"
import { Card, CardContent } from "@/components/ui/Card"
import { Shield, Lightbulb, Users2, Target } from "lucide-react"
import { StartWorkspaceButton } from "@/components/workspace/StartWorkspaceButton"
import Head from "next/head"

export default function About() {
  const values = [
    {
      icon: <Lightbulb className="w-6 h-6 text-indigo-600" />,
      title: "الابتكار المستمر",
      description: "نطوّر باستمرار أحدث أدوات التحليل ومعالجة البيانات لتبسيط دراسات الجدوى لعملائنا.",
    },
    {
      icon: <Shield className="w-6 h-6 text-indigo-600" />,
      title: "البساطة والدقة",
      description: "نلغي التعقيد المحاسبي في الواجهات، لكننا نحتفظ بأدق المعادلات الرياضية لحساب مؤشرات الأرباح.",
    },
    {
      icon: <Users2 className="w-6 h-6 text-indigo-600" />,
      title: "تمكين رواد الأعمال",
      description: "رسالتنا هي إتاحة الأدوات الاستشارية عالية التكلفة لجميع المبتدئين والشركات الصغيرة مجاناً أو برمز بسيط.",
    },
  ]

  return (
    <PublicLayout>
      <Head>
        <title>من نحن | Enterplan</title>
        <meta name="description" content="تعرف على Enterplan وكيف نساعد رواد الأعمال في بناء دراسات الجدوى والخطط الاستراتيجية والمالية." />
        <link rel="canonical" href="https://feasibilitysuite.com/about" />
        <meta property="og:title" content="من نحن | Enterplan" />
        <meta property="og:description" content="تعرف على Enterplan وكيف نساعد رواد الأعمال في بناء دراسات الجدوى والخطط الاستراتيجية والمالية." />
        <meta property="og:url" content="https://feasibilitysuite.com/about" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Enterplan" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="من نحن | Enterplan" />
        <meta name="twitter:description" content="تعرف على Enterplan وكيف نساعد رواد الأعمال في بناء دراسات الجدوى والخطط الاستراتيجية والمالية." />
        <meta name="author" content="CoreLogic Systems" />
        <link rel="author" href="https://www.corelogic-system.my/" />
      </Head>
      {/* Header Section */}
      <section className="bg-slate-50 border-b border-slate-200 py-16 animate-fade-in-up">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-4">
          <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">من نحن</h1>
          <p className="text-lg text-slate-600 max-w-2xl leading-relaxed">
            تعرف على القصة وراء تأسيس Enterplan ورسالتنا لخدمة منظومة ريادة الأعمال العربية.
          </p>
        </div>
      </section>

      {/* Story Section */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Story Text */}
            <div className="flex flex-col items-start gap-6 text-right animate-fade-in-up" style={{ animationDelay: '100ms' }}>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
                قصتنا: تبسيط التخطيط المالي للمشاريع الناشئة
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                بدأت فكرة المنصة عندما واجه مؤسسونا صعوبة بالغة في حساب التدفقات النقدية وفترة الاسترداد لتأسيس مشروع صغير، ووجدا أن الذهاب للمكاتب الاستشارية يتطلب ميزانيات ضخمة وأسابيع من الانتظار.
              </p>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                من هنا انطلقت الرؤية: لماذا لا نستخدم قوة المحركات التحليلية والنماذج المالية المبرمجة لإعداد تقارير مالية وسوقية احترافية فورية وبأسعار رمزية؟ اليوم، يساعد Enterplan آلاف المبتدئين شهرياً في فهم وتصميم دراسات مشاريعهم بثقة وأمان.
              </p>
            </div>

            {/* Visual Block */}
            <div className="p-8 sm:p-10 lg:p-12 bg-brand-navy text-white rounded-xl border border-white/10 shadow-md flex flex-col justify-center gap-6 relative overflow-hidden animate-fade-in-up" style={{ animationDelay: '200ms' }}>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.06]"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, #FFFFFF 1px, transparent 1px), linear-gradient(to bottom, #FFFFFF 1px, transparent 1px)",
                  backgroundSize: "40px 40px",
                }}
              />
              <div className="relative z-10 flex flex-col gap-5">
                <div className="w-12 h-12 bg-brand-blue/20 border border-brand-blue/40 rounded-lg flex items-center justify-center text-[#3B6BFF]">
                  <Target className="w-6 h-6" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white">رؤيتنا ورسالتنا</h3>
                <p className="text-sm sm:text-base leading-relaxed text-[#9BA6BC]">
                  أن نصبح المنصة الاستشارية الذكية الأولى والأكثر استخداماً في الوطن العربي لدعم أصحاب المشاريع الصغيرة والمتوسطة، ومساعدتهم في كتابة تقارير جاذبة وموثوقة تسهل عملية جذب التمويل البنكي والاستثماري.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Values Grid */}
      <section className="py-20 bg-slate-50 border-t border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-fade-in-up" style={{ animationDelay: '300ms' }}>
          <div className="text-center mb-16 flex flex-col gap-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">المبادئ والقيم التي تقودنا</h2>
            <p className="text-slate-600">نحن نؤمن بالشفافية والابتكار المستمر لمساعدة عملائنا.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {values.map((val, i) => (
              <Card key={i} className="hover:shadow-md transition-shadow duration-200">
                <CardContent className="p-6 flex flex-col gap-4">
                  <div className="w-12 h-12 bg-indigo-50 rounded-lg flex items-center justify-center">
                    {val.icon}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">{val.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{val.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <section className="py-16 bg-white border-t border-slate-200 animate-fade-in-up" style={{ animationDelay: '400ms' }}>
        <div className="max-w-4xl mx-auto px-4 text-center flex flex-col items-center gap-6">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">انضم إلينا واصنع مستقبلك الاستثماري</h2>
          <StartWorkspaceButton className="bg-primary hover:bg-primary-dark text-white px-8 py-3 rounded-lg font-medium shadow-sm transition-all duration-200" />
        </div>
      </section>
    </PublicLayout>
  )
}
