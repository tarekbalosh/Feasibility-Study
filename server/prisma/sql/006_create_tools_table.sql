-- Create tools table for dynamic tool management
CREATE TABLE IF NOT EXISTS "tools" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "access_level" TEXT NOT NULL DEFAULT 'public',
  "coming_soon" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" TEXT,
  CONSTRAINT "tools_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tools_slug_key" ON "tools"("slug");
CREATE INDEX IF NOT EXISTS "tools_is_enabled_idx" ON "tools"("is_enabled");

INSERT INTO "tools" ("slug", "name", "description", "is_enabled", "access_level", "coming_soon")
VALUES
  ('feasibility-study', 'دراسة الجدوى الذكية', 'أنشئ دراسة جدوى احترافية متكاملة لمشروعك بالذكاء الاصطناعي خلال دقائق.', true, 'public', false),
  ('swot', 'تحليل SWOT', 'اكتشف نقاط قوة مشروعك وضعفه والفرص والتهديدات المحيطة به في تحليل رباعي واحد.', true, 'public', false),
  ('pest', 'تحليل PEST', 'حلّل البيئة الخارجية لمشروعك عبر الأبعاد السياسية والاقتصادية والاجتماعية والتقنية والقانونية، يدوياً أو بمساعدة الذكاء الاصطناعي.', true, 'public', false),
  ('porter', 'تحليل قوى بورتر الخمس', 'حلل البيئة التنافسية لقطاعك وقس مدى جاذبيته عبر قوى بورتر، يدوياً أو باستخدام الذكاء الاصطناعي.', true, 'public', false),
  ('pricing-calculator', 'حاسبة التسعير', 'حدّد السعر الأمثل لمنتجك أو خدمتك بناءً على التكلفة وهامش الربح المستهدف.', true, 'public', true),
  ('loan-calculator', 'حاسبة التمويل والأقساط', 'اعرف قيمة القسط الشهري وإجمالي التكلفة قبل التوقيع على أي تمويل.', true, 'public', true),
  ('roi-calculator', 'حاسبة العائد على الاستثمار', 'قس جدوى استثمارك عبر ROI و IRR وفترة استرداد رأس المال.', true, 'public', true),
  ('business-plan', 'مولّد خطة العمل', 'حوّل فكرتك إلى خطة عمل مكتوبة ومنظّمة جاهزة للعرض على المستثمرين.', true, 'auth_required', true)
ON CONFLICT ("slug") DO NOTHING;
