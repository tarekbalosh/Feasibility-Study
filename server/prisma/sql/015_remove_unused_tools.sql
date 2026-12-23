-- حذف الأدوات الملغاة من جدول الأدوات في قاعدة البيانات
DELETE FROM "tools"
WHERE "slug" IN (
  'pricing-calculator',
  'loan-calculator',
  'roi-calculator',
  'business-plan'
);
