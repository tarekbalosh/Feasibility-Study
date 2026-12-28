import React, { useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  DollarSign,
  ExternalLink,
  FileText,
  Layers,
  Loader2,
  Printer,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { getToolRun } from '@/services/toolRuns.service';
import { getPlanSheet } from '@/services/plan.service';
import { pestService } from '@/services/pest.service';
import { porterService } from '@/services/porter.service';
import { getToolBySlug, getToolStartPath } from '@/config/tools.registry';
import { formatDate, formatNumber, formatPercent } from '@/utils/formatters';
import { EnterplanLogo } from '@/components/brand/EnterplanLogo';
import {
  CATEGORIES_ORDER,
  CATEGORY_LABELS,
  DIMENSIONS_ORDER,
  PEST_DIMENSION_CONFIG,
  type PestAnalysisDetail,
} from '@/types/pest';
import {
  FIELD_LABELS as PORTER_FIELD_LABELS,
  FORCES_ORDER,
  PORTER_FORCE_CONFIG,
  forcesToFactorsMap,
  type PorterAnalysisDetail,
  type PorterFieldKey,
} from '@/types/porter';
import type {
  SwotAnalysis,
  SwotImportance,
  SwotInput,
  SwotItem,
  SwotPriority,
  SwotQuadrantKey,
} from '@/types/swot';

const STAGE_LABELS: Record<string, string> = {
  idea: 'فكرة مشروع (لم تُنفَّذ بعد)',
  running: 'مشروع قائم ويعمل حاليًا',
  expansion: 'مشروع قائم في مرحلة توسّع',
};

const IMPORTANCE_META: Record<SwotImportance, { label: string; cls: string }> = {
  high: { label: 'أهمية عالية', cls: 'bg-red-50 text-red-700 border-red-200' },
  medium: { label: 'أهمية متوسطة', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  low: { label: 'أهمية منخفضة', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

const HORIZON_META: Record<string, { label: string; cls: string }> = {
  '30d': { label: 'خلال 30 يومًا', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  '60d': { label: 'خلال 60 يومًا', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  '90d': { label: 'خلال 90 يومًا', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
};

const TASK_STATUS_META: Record<string, { label: string; cls: string }> = {
  completed: { label: 'أنجزت', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  in_progress: { label: 'قيد الإنجاز', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  overdue: { label: 'متأخرة', cls: 'bg-red-50 text-red-700 border-red-200' },
  not_started: { label: 'لم تبدأ', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

const TASK_IMPORTANCE_META: Record<string, { label: string; cls: string }> = {
  high: { label: 'عالية', cls: 'bg-red-50 text-red-700 border-red-200' },
  medium: { label: 'متوسطة', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  normal: { label: 'عادية', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

const REFERENCE_LABELS: Record<string, string> = {
  swot: 'تحليل SWOT',
  pest: 'تحليل PEST',
  porter: 'قوى بورتر',
  'feasibility-study': 'دراسة الجدوى',
  management: 'توجيه إداري',
  kpi: 'مؤشر أداء',
  need: 'احتياج',
  custom: 'مخصص',
};

const SWOT_QUADRANT_META: Array<{
  key: SwotQuadrantKey;
  letter: string;
  title: string;
  subtitle: string;
  icon: typeof TrendingUp;
  badgeBg: string;
  headerBg: string;
  border: string;
  dot: string;
  statText: string;
}> = [
  {
    key: 'strengths',
    letter: 'S',
    title: 'نقاط القوة',
    subtitle: 'عوامل داخلية تعمل لصالح المشروع',
    icon: TrendingUp,
    badgeBg: 'bg-emerald-600',
    headerBg: 'bg-emerald-50/70',
    border: 'border-emerald-200/80',
    dot: 'bg-emerald-500',
    statText: 'text-emerald-700',
  },
  {
    key: 'weaknesses',
    letter: 'W',
    title: 'نقاط الضعف',
    subtitle: 'عوامل داخلية تحتاج معالجة',
    icon: TrendingDown,
    badgeBg: 'bg-rose-600',
    headerBg: 'bg-rose-50/70',
    border: 'border-rose-200/80',
    dot: 'bg-rose-500',
    statText: 'text-rose-700',
  },
  {
    key: 'opportunities',
    letter: 'O',
    title: 'الفرص',
    subtitle: 'عوامل خارجية يمكن اقتناصها',
    icon: Target,
    badgeBg: 'bg-sky-600',
    headerBg: 'bg-sky-50/70',
    border: 'border-sky-200/80',
    dot: 'bg-sky-500',
    statText: 'text-sky-700',
  },
  {
    key: 'threats',
    letter: 'T',
    title: 'المخاطر',
    subtitle: 'عوامل خارجية يجب التحوّط لها',
    icon: AlertTriangle,
    badgeBg: 'bg-amber-600',
    headerBg: 'bg-amber-50/70',
    border: 'border-amber-200/80',
    dot: 'bg-amber-500',
    statText: 'text-amber-700',
  },
];

const STRATEGY_GROUPS: Array<{
  key: 'so' | 'wo' | 'st' | 'wt';
  title: string;
  badge: string;
  desc: string;
  badgeClass: string;
}> = [
  {
    key: 'so',
    title: 'استراتيجيات هجومية (قوة × فرصة)',
    badge: 'SO',
    desc: 'استثمار نقاط القوة لاقتناص الفرص الواعدة',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    key: 'wo',
    title: 'استراتيجيات تطويرية (ضعف × فرصة)',
    badge: 'WO',
    desc: 'معالجة نقاط الضعف عبر استغلال الفرص المتاحة',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    key: 'st',
    title: 'استراتيجيات دفاعية (قوة × خطر)',
    badge: 'ST',
    desc: 'توظيف نقاط القوة لتخفيف أثر المخاطر الخارجية',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    key: 'wt',
    title: 'استراتيجيات انكفائية (ضعف × خطر)',
    badge: 'WT',
    desc: 'الحد من الضعف وتجنّب التعرّض للتهديدات',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
];

const SectionHeading: React.FC<{
  index: number;
  title: string;
  subtitle?: string;
  badge?: string;
}> = ({ index, title, subtitle, badge }) => (
  <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-slate-200/80">
    <div className="flex items-center gap-2.5">
      <span className="w-7 h-7 rounded-lg bg-brand-blue-light text-brand-blue border border-brand-blue-border text-xs font-bold flex items-center justify-center shrink-0">
        {formatNumber(index)}
      </span>
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
    </div>
    {badge && (
      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
        {badge}
      </span>
    )}
  </div>
);

const ProjectInputsSection: React.FC<{ input: Partial<SwotInput> | null; sectionIndex: number }> = ({
  input,
  sectionIndex,
}) => {
  if (!input) return null;
  const rows: Array<{ label: string; value?: string }> = [
    { label: 'اسم المشروع / الفكرة', value: input.projectName },
    { label: 'القطاع', value: input.sector },
    { label: 'مرحلة المشروع', value: input.stage ? STAGE_LABELS[input.stage] ?? input.stage : undefined },
    { label: 'السوق / الفئة المستهدفة', value: input.targetMarket },
    { label: 'المنافسون الرئيسيون', value: input.competitors },
  ].filter((r) => Boolean(r.value && String(r.value).trim()));

  if (rows.length === 0 && !input.description?.trim()) return null;

  return (
    <section className="space-y-4 break-inside-avoid">
      <SectionHeading
        index={sectionIndex}
        title="ملف المشروع والمدخلات"
        subtitle="البيانات الأساسية التي بُني عليها هذا التحليل"
      />
      <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
        {rows.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((r) => (
              <div key={r.label} className="bg-white rounded-xl border border-slate-200/80 p-3.5">
                <p className="text-[11px] font-medium text-slate-400 mb-1">{r.label}</p>
                <p className="text-sm font-semibold text-slate-800 leading-snug">{r.value}</p>
              </div>
            ))}
          </div>
        )}
        {input.description?.trim() && (
          <div className="bg-white rounded-xl border border-slate-200/80 p-4">
            <p className="text-[11px] font-medium text-slate-400 mb-1">وصف المشروع ونشاطه</p>
            <p className="text-sm text-slate-700 leading-7 whitespace-pre-line">
              {input.description}
            </p>
          </div>
        )}
      </div>
    </section>
  );
};

const SwotReportBody: React.FC<{
  output: SwotAnalysis;
  input: Partial<SwotInput> | null;
  hasPlanSection: boolean;
  operationalGoalsCount?: number;
}> = ({ output, input, operationalGoalsCount = 0 }) => {
  const sCount = Array.isArray(output.strengths) ? output.strengths.length : 0;
  const wCount = Array.isArray(output.weaknesses) ? output.weaknesses.length : 0;
  const oCount = Array.isArray(output.opportunities) ? output.opportunities.length : 0;
  const tCount = Array.isArray(output.threats) ? output.threats.length : 0;

  const totalStrategies = STRATEGY_GROUPS.reduce(
    (sum, g) => sum + (Array.isArray(output.strategies?.[g.key]) ? output.strategies[g.key].length : 0),
    0
  );

  const priorities: SwotPriority[] = Array.isArray(output.priorities) ? output.priorities : [];

  // تجميع جميع الأهداف (الذكية + التقليدية) دون تكرار مع توضيح النوع
  const unifiedGoals = useMemo(() => {
    const seenTexts = new Set<string>();
    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ');

    const smartEntries: Array<{ id: string; text: string; type: string; typeCls: string; isAi: boolean }> = [];
    Object.entries(output.smartifiedGoals || {}).forEach(([key, text]) => {
      const cleaned = typeof text === 'string' ? text.trim() : '';
      if (!cleaned) return;
      const norm = normalize(cleaned);
      if (seenTexts.has(norm)) return;
      seenTexts.add(norm);
      smartEntries.push({
        id: key,
        text: cleaned,
        type: 'SMART',
        typeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        isAi: true,
      });
    });

    const tradList: Array<{ id: string; text: string; type: string; typeCls: string; isAi: boolean }> = [];
    Object.entries(output.traditionalGoals || {}).forEach(([groupKey, arr]) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((g, idx) => {
        const cleaned = g?.text?.trim() || '';
        if (!cleaned) return;
        const norm = normalize(cleaned);
        if (seenTexts.has(norm)) return;
        seenTexts.add(norm);
        tradList.push({
          id: `${groupKey}-${idx}`,
          text: cleaned,
          type: 'تقليدي',
          typeCls: 'bg-slate-100 text-slate-700 border-slate-200',
          isAi: Boolean(g.isAi),
        });
      });
    });

    return [...smartEntries, ...tradList];
  }, [output.smartifiedGoals, output.traditionalGoals]);

  let nextIdx = 1;
  const inputSectionIdx = input ? nextIdx++ : 0;
  const summarySectionIdx = output.summary ? nextIdx++ : 0;
  const matrixSectionIdx = nextIdx++;
  const strategiesSectionIdx = totalStrategies > 0 ? nextIdx++ : 0;
  const prioritiesSectionIdx = priorities.length > 0 ? nextIdx++ : 0;
  const goalsSectionIdx = unifiedGoals.length > 0 ? nextIdx++ : 0;

  return (
    <div className="space-y-9">
      {/* مؤشرات سريعة */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 break-inside-avoid">
        {[
          { label: 'نقاط القوة', value: sCount, cls: 'border-emerald-200/80 bg-emerald-50/40 text-emerald-700' },
          { label: 'نقاط الضعف', value: wCount, cls: 'border-rose-200/80 bg-rose-50/40 text-rose-700' },
          { label: 'الفرص', value: oCount, cls: 'border-sky-200/80 bg-sky-50/40 text-sky-700' },
          { label: 'المخاطر', value: tCount, cls: 'border-amber-200/80 bg-amber-50/40 text-amber-700' },
          { label: 'الاستراتيجيات', value: totalStrategies, cls: 'border-indigo-200/80 bg-indigo-50/40 text-indigo-700' },
          { label: 'الأهداف', value: Math.max(unifiedGoals.length, operationalGoalsCount), cls: 'border-slate-200 bg-slate-50 text-slate-700' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-xl border px-3.5 py-3 flex flex-col items-center justify-center text-center ${kpi.cls}`}
          >
            <span className="text-xl font-bold tabular-nums">{formatNumber(kpi.value)}</span>
            <span className="text-[11px] font-medium mt-0.5">{kpi.label}</span>
          </div>
        ))}
      </div>

      {/* ملف المشروع والمدخلات */}
      {input && <ProjectInputsSection input={input} sectionIndex={inputSectionIdx} />}

      {/* الملخص التنفيذي */}
      {output.summary && (
        <section className="space-y-3 break-inside-avoid">
          <SectionHeading
            index={summarySectionIdx}
            title="الملخص التنفيذي"
            subtitle="خلاصة الموقع الاستراتيجي وأولوية المرحلة القادمة"
          />
          <div className="rounded-2xl bg-slate-900 text-white p-6 sm:p-7 print:bg-slate-50 print:text-slate-900 print:border print:border-slate-300">
            <p className="text-sm sm:text-[15px] leading-8 text-slate-100 print:text-slate-800">
              {output.summary}
            </p>
          </div>
        </section>
      )}

      {/* مصفوفة SWOT الرباعية كاملة */}
      <section className="space-y-4">
        <SectionHeading
          index={matrixSectionIdx}
          title="مصفوفة تحليل SWOT التفصيلية"
          subtitle="جميع العوامل الداخلية والخارجية مع الشرح ودرجة الأهمية والمصدر"
          badge={`${formatNumber(sCount + wCount + oCount + tCount)} بندًا`}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SWOT_QUADRANT_META.map((meta) => {
            const Icon = meta.icon;
            const items: SwotItem[] = Array.isArray(output[meta.key]) ? output[meta.key] : [];
            return (
              <div
                key={meta.key}
                className={`rounded-2xl border ${meta.border} bg-white overflow-hidden break-inside-avoid`}
              >
                <div
                  className={`px-4 py-3 ${meta.headerBg} border-b ${meta.border} flex items-center justify-between gap-2`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg ${meta.badgeBg} text-white text-xs font-black flex items-center justify-center shrink-0`}
                    >
                      {meta.letter}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{meta.title}</h3>
                      <p className="text-[11px] text-slate-500 truncate">{meta.subtitle}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-semibold bg-white/90 border border-slate-200/80 text-slate-700 px-2 py-0.5 rounded-full">
                      {formatNumber(items.length)} بنود
                    </span>
                    <Icon className="w-4 h-4 text-slate-500" />
                  </div>
                </div>
                <div className="p-4">
                  {items.length === 0 ? (
                    <p className="text-xs text-slate-400">لا توجد بنود مسجلة في هذا القسم.</p>
                  ) : (
                    <ul className="space-y-3.5">
                      {items.map((item, idx) => {
                        const imp = item.importance ? IMPORTANCE_META[item.importance] : null;
                        return (
                          <li
                            key={`${meta.key}-${idx}`}
                            className="flex items-start gap-2.5 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                          >
                            <span className={`w-2 h-2 rounded-full ${meta.dot} mt-2 shrink-0`} />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <p className="text-sm font-semibold text-slate-800 leading-snug">
                                  {item.title}
                                </p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {imp && (
                                    <span
                                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${imp.cls}`}
                                    >
                                      {imp.label}
                                    </span>
                                  )}
                                  {item.source && (
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded border bg-slate-50 text-slate-500 border-slate-200">
                                      {item.source === 'user' ? 'اختيار المستخدم' : 'اقتراح آلي'}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {item.detail && (
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  {item.detail}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* الاستراتيجيات المستخرجة */}
      {totalStrategies > 0 && (
        <section className="space-y-4 break-inside-avoid">
          <SectionHeading
            index={strategiesSectionIdx}
            title="الاستراتيجيات المستخرجة من التقاطعات"
            subtitle="خيارات استراتيجية عملية ناتجة عن ربط أرباع المصفوفة"
            badge={`${formatNumber(totalStrategies)} استراتيجيات`}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {STRATEGY_GROUPS.map((group) => {
              const list = Array.isArray(output.strategies?.[group.key])
                ? output.strategies[group.key]
                : [];
              if (list.length === 0) return null;
              return (
                <div
                  key={group.key}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${group.badgeClass}`}
                      >
                        {group.badge}
                      </span>
                      <h3 className="text-sm font-bold text-slate-800">{group.title}</h3>
                    </div>
                    <p className="text-[11px] text-slate-500">{group.desc}</p>
                  </div>
                  <ul className="space-y-2.5 pt-1">
                    {list.map((text, i) => (
                      <li
                        key={`${group.key}-${i}`}
                        className="flex items-start gap-2 text-xs sm:text-sm text-slate-700 leading-relaxed"
                      >
                        <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5 shrink-0 mt-0.5">
                          {group.badge}-{i + 1}
                        </span>
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* أولويات الـ 90 يومًا */}
      {priorities.length > 0 && (
        <section className="space-y-4 break-inside-avoid">
          <SectionHeading
            index={prioritiesSectionIdx}
            title="أولويات التنفيذ للـ 90 يومًا القادمة"
            subtitle="أهم الإجراءات العاجلة ومبرراتها ومؤشر قياس النجاح"
            badge={`${formatNumber(priorities.length)} أولويات`}
          />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {priorities.map((p, i) => {
              const horizon = HORIZON_META[p.horizon] ?? {
                label: p.horizon || 'قريبًا',
                cls: 'bg-slate-100 text-slate-600 border-slate-200',
              };
              return (
                <div
                  key={`${p.sourceStrategyId}-${i}`}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${horizon.cls}`}>
                        {horizon.label}
                      </span>
                      {p.sourceStrategyId && (
                        <span className="text-[10px] font-mono font-semibold text-slate-500">
                          مرجع: {p.sourceStrategyId.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">{p.action}</h3>
                    {p.rationale && (
                      <p className="text-xs text-slate-600 leading-relaxed">{p.rationale}</p>
                    )}
                  </div>
                  {p.successMetric && (
                    <div className="pt-2.5 border-t border-slate-100">
                      <p className="text-[10px] font-semibold text-slate-400 mb-0.5">مؤشر النجاح</p>
                      <p className="text-xs font-medium text-emerald-700 leading-relaxed">
                        {p.successMetric}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* جميع الأهداف الاستراتيجية */}
      {unifiedGoals.length > 0 && (
        <section className="space-y-4 break-inside-avoid">
          <SectionHeading
            index={goalsSectionIdx}
            title="الأهداف الاستراتيجية المعتمدة"
            subtitle="جميع الأهداف المصاغة بطريقة SMART والأهداف التقليدية المرتبطة بالتحليل"
            badge={`${formatNumber(unifiedGoals.length)} أهداف`}
          />
          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
            {unifiedGoals.map((goal, i) => (
              <div key={goal.id} className="p-4 flex items-start gap-3">
                <span className="w-6 h-6 rounded-full bg-brand-blue-light text-brand-blue text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {formatNumber(i + 1)}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-800 leading-relaxed">{goal.text}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${goal.typeCls}`}>
                    {goal.type}
                  </span>
                  {goal.isAi && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      <Sparkles size={10} />
                      ذكي
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

const cleanMemberLabel = (raw?: string | null): string => {
  if (!raw) return '—';
  // إزالة البريد الإلكتروني بين قوسين إن وُجد في اسم العضو لإبقاء الجدول مرتبًا ومقروءًا
  return raw.replace(/\s*\([^@\s]+@[^)\s]+\)\s*$/, '').trim() || raw;
};

const OperationalPlanSection: React.FC<{
  sheet: any;
  sectionIndex: number;
}> = ({ sheet, sectionIndex }) => {
  const rows: any[] = Array.isArray(sheet?.rows) ? sheet.rows : [];
  const summary = sheet?.summary || {
    totalGoals: 0,
    totalTasks: 0,
    overdueTasks: 0,
    avgProgress: 0,
    totalBudget: 0,
  };

  // تجميع الصفوف حسب الهدف حتى يظهر كل هدف مرة واحدة برقم واحد مع جميع مهامه
  const goalGroups = useMemo(() => {
    const groups: Array<{
      key: string;
      goalTitle: string;
      goalProgress: number;
      hasGoalId: boolean;
      refLabel: string;
      rows: any[];
    }> = [];
    const indexByKey = new Map<string, number>();

    rows.forEach((row, idx) => {
      const key = row.goalId
        ? `${row.planId || 'p'}:${row.goalId}`
        : `title:${row.planId || 'p'}:${row.goalTitle || idx}`;

      const existingIdx = indexByKey.get(key);
      if (existingIdx !== undefined) {
        groups[existingIdx].rows.push(row);
      } else {
        const refLabel =
          REFERENCE_LABELS[row.referenceType || row.source] ||
          row.source ||
          '—';
        indexByKey.set(key, groups.length);
        groups.push({
          key,
          goalTitle: row.goalTitle || '—',
          goalProgress: Number(row.goalProgress ?? 0),
          hasGoalId: Boolean(row.goalId),
          refLabel,
          rows: [row],
        });
      }
    });

    return groups;
  }, [rows]);

  if (rows.length === 0 && summary.totalGoals === 0) return null;

  const completedTasks = rows.filter((r) => r.taskId && r.status === 'completed').length;
  const inProgressTasks = rows.filter((r) => r.taskId && r.status === 'in_progress').length;

  return (
    <section className="space-y-5 pt-2">
      <SectionHeading
        index={sectionIndex}
        title="الخطة التشغيلية والمهام التنفيذية"
        subtitle="كل هدف مُرقَّم مرة واحدة مع جميع المهام التابعة له والمسؤولين والمواعيد والموازنة"
        badge={`${formatNumber(goalGroups.length)} هدف · ${formatNumber(summary.totalTasks)} مهمة`}
      />

      {/* ملخص الخطة التنفيذية */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 break-inside-avoid">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-brand-blue mb-1">
            <TrendingUp size={14} />
            <span className="text-[11px] font-medium">نسبة الإنجاز</span>
          </div>
          <p className="text-lg font-bold text-slate-900 tabular-nums">
            {formatPercent(Math.round(summary.avgProgress || 0))}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-slate-500 mb-1">
            <Target size={14} />
            <span className="text-[11px] font-medium">الأهداف</span>
          </div>
          <p className="text-lg font-bold text-slate-900 tabular-nums">
            {formatNumber(goalGroups.length)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-indigo-600 mb-1">
            <ClipboardList size={14} />
            <span className="text-[11px] font-medium">إجمالي المهام</span>
          </div>
          <p className="text-lg font-bold text-slate-900 tabular-nums">
            {formatNumber(summary.totalTasks || 0)}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-emerald-700 mb-1">
            <CheckCircle2 size={14} />
            <span className="text-[11px] font-medium">مكتملة</span>
          </div>
          <p className="text-lg font-bold text-emerald-700 tabular-nums">
            {formatNumber(completedTasks)}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-amber-700 mb-1">
            <Clock size={14} />
            <span className="text-[11px] font-medium">قيد التنفيذ / متأخرة</span>
          </div>
          <p className="text-lg font-bold text-amber-700 tabular-nums">
            {formatNumber(inProgressTasks)} /{' '}
            <span className={summary.overdueTasks > 0 ? 'text-red-600' : ''}>
              {formatNumber(summary.overdueTasks || 0)}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-center">
          <div className="flex items-center justify-center gap-1 text-slate-600 mb-1">
            <DollarSign size={14} />
            <span className="text-[11px] font-medium">إجمالي الموازنة</span>
          </div>
          <p className="text-lg font-bold text-slate-900 tabular-nums">
            {formatNumber(summary.totalBudget || 0)}
          </p>
        </div>
      </div>

      {/* بطاقات الأهداف — كل هدف في بطاقة مستقلة مع جدول مهام بعرض كامل بدون تمرير أفقي */}
      <div className="space-y-4">
        {goalGroups.map((group, gIdx) => {
          const goalNumber = gIdx + 1;
          const goalPct = Math.round(group.goalProgress || 0);
          const taskRows = group.rows.filter((r) => Boolean(r.taskId));
          const goalBudget = taskRows.reduce((sum, r) => sum + Number(r.budget ?? 0), 0);

          return (
            <div
              key={group.key}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden break-inside-avoid shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              {/* ترويسة الهدف */}
              <div className="bg-slate-50/80 border-b border-slate-200 px-4 sm:px-5 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-brand-blue-light text-brand-blue border border-brand-blue-border text-xs font-bold tabular-nums shrink-0 mt-0.5">
                    {formatNumber(goalNumber)}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
                      {group.goalTitle}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="inline-block font-semibold px-2 py-0.5 rounded-md bg-white text-slate-600 border border-slate-200">
                        {group.refLabel}
                      </span>
                      <span className="text-slate-500">
                        {formatNumber(taskRows.length)} مهام مرتبطة
                      </span>
                      {goalBudget > 0 && (
                        <span className="text-slate-600 font-medium tabular-nums">
                          · الموازنة: {formatNumber(goalBudget)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* شريط إنجاز الهدف بعرض متوازن */}
                {group.hasGoalId && (
                  <div className="w-full lg:w-52 shrink-0 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                      <span>إنجاز الهدف</span>
                      <span className="font-bold text-slate-800 tabular-nums">
                        {formatPercent(goalPct)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-blue transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, goalPct))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* جدول المهام التابع للهدف */}
              {taskRows.length === 0 ? (
                <div className="px-5 py-4 text-xs text-slate-400 italic">
                  لا توجد مهام مضافة لهذا الهدف بعد.
                </div>
              ) : (
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full text-right border-collapse print:text-[10px]">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500 bg-white">
                        <th className="py-2.5 px-3 whitespace-nowrap text-center w-14">#</th>
                        <th className="py-2.5 px-3 min-w-[210px]">المهمة التنفيذية</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">المسؤول</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">المتابع</th>
                        <th className="py-2.5 px-3 whitespace-nowrap">الموعد</th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-center">الأهمية</th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-center">الحالة</th>
                        <th className="py-2.5 px-2.5 whitespace-nowrap text-center">الوزن</th>
                        <th className="py-2.5 px-2.5 whitespace-nowrap text-center">الإنجاز</th>
                        <th className="py-2.5 px-3 whitespace-nowrap text-center">التكلفة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                      {taskRows.map((row, tIdx) => {
                        const st = row.status ? TASK_STATUS_META[row.status] : null;
                        const imp = row.importance ? TASK_IMPORTANCE_META[row.importance] : null;
                        const assigneeLabel = cleanMemberLabel(row.assignee?.name || row.assigneeName);
                        const followerLabel = cleanMemberLabel(row.follower?.name || row.followerName);
                        const extraNeedParty = [row.need, row.party].filter(Boolean).join(' · ');

                        return (
                          <tr
                            key={row.rowId || `${group.key}-${tIdx}`}
                            className={`${
                              tIdx % 2 === 1 ? 'bg-slate-50/55' : 'bg-white'
                            } hover:bg-indigo-50/30 transition-colors align-top`}
                          >
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span className="text-[10px] font-mono font-semibold text-slate-500 bg-slate-100 rounded px-1.5 py-0.5 tabular-nums">
                                {goalNumber}.{tIdx + 1}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 leading-relaxed">
                              <div className="font-medium text-slate-800">{row.meansTitle || '—'}</div>
                              {extraNeedParty && (
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  الاحتياج / الجهة: {extraNeedParty}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">{assigneeLabel}</td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-500">
                              {followerLabel}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                              {row.dueDate
                                ? formatDate(row.dueDate, {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  })
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-center">
                              {imp ? (
                                <span
                                  className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${imp.cls}`}
                                >
                                  {imp.label}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-center">
                              {st ? (
                                <span
                                  className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${st.cls}`}
                                >
                                  {st.label}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 text-center tabular-nums">
                              {row.weight !== null && row.weight !== undefined
                                ? `${formatNumber(row.weight)}%`
                                : '—'}
                            </td>
                            <td className="py-2.5 px-2.5 text-center tabular-nums">
                              {row.progress !== null && row.progress !== undefined
                                ? formatPercent(Math.round(row.progress))
                                : '—'}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-center tabular-nums font-medium text-slate-800">
                              {row.budget !== null && row.budget !== undefined && Number(row.budget) > 0
                                ? formatNumber(row.budget)
                                : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

const GenericReportBody: React.FC<{
  output: any;
  input: any;
  summary?: string | null;
}> = ({ output, input, summary }) => {
  const sections = useMemo(() => {
    const list: Array<{ title: string; items: string[] }> = [];

    const addEntry = (title: string, val: unknown) => {
      if (typeof val === 'string' && val.trim()) {
        list.push({ title, items: [val.trim()] });
      } else if (Array.isArray(val)) {
        const strs = val
          .map((x) => {
            if (typeof x === 'string') return x.trim();
            if (x && typeof x === 'object') {
              const obj = x as Record<string, unknown>;
              return String(obj.title || obj.content || obj.text || obj.action || obj.label || '').trim();
            }
            return '';
          })
          .filter(Boolean);
        if (strs.length > 0) list.push({ title, items: strs });
      }
    };

    if (output && typeof output === 'object') {
      addEntry('الملخص التنفيذي', output.executiveSummary ?? output.summary);
      addEntry('أبرز النتائج', output.keyFindings ?? output.findings);
      addEntry('التوصيات', output.recommendations);
      addEntry('مؤشرات الربحية والأداء', output.profitabilityIndicators);
    }

    if (list.length === 0 && summary?.trim()) {
      list.push({ title: 'ملخص التقرير', items: [summary.trim()] });
    }
    return list;
  }, [output, summary]);

  const inputRows = useMemo(() => {
    if (!input || typeof input !== 'object') return [];
    const labels: Record<string, string> = {
      projectName: 'اسم المشروع',
      sector: 'القطاع',
      industry: 'النشاط',
      countryRegion: 'الدولة / المنطقة',
      targetMarket: 'السوق المستهدف',
      competitors: 'المنافسون',
      description: 'الوصف',
    };
    return Object.entries(input)
      .filter(([k, v]) => labels[k] && typeof v === 'string' && v.trim())
      .map(([k, v]) => ({ label: labels[k], value: String(v).trim() }));
  }, [input]);

  return (
    <div className="space-y-6">
      {inputRows.length > 0 && (
        <section className="space-y-3 break-inside-avoid">
          <SectionHeading index={1} title="بيانات المشروع والمدخلات" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {inputRows.map((r) => (
              <div key={r.label} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <p className="text-[11px] font-medium text-slate-400 mb-0.5">{r.label}</p>
                <p className="text-sm font-semibold text-slate-800 leading-relaxed">{r.value}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {sections.map((section, i) => (
        <section key={section.title} className="space-y-3 break-inside-avoid">
          <SectionHeading index={i + (inputRows.length > 0 ? 2 : 1)} title={section.title} />
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            {section.items.length === 1 ? (
              <p className="text-sm text-slate-700 leading-8">{section.items[0]}</p>
            ) : (
              <ul className="space-y-2">
                {section.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-blue mt-2 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ))}
    </div>
  );
};

const PestReportBody: React.FC<{
  analysis: PestAnalysisDetail;
}> = ({ analysis }) => {
  const inputRows = [
    { label: 'اسم المشروع', value: analysis.projectName },
    { label: 'القطاع / النشاط', value: analysis.industry },
    { label: 'الدولة / المنطقة', value: analysis.countryRegion },
  ].filter((r) => Boolean(r.value && String(r.value).trim()));

  const totalFactors = analysis.factorsFlat?.length ?? 0;
  const trendsCount = DIMENSIONS_ORDER.reduce((sum, d) => sum + (analysis.factors?.[d]?.trend?.length ?? 0), 0);
  const posCount = DIMENSIONS_ORDER.reduce((sum, d) => sum + (analysis.factors?.[d]?.positive_impact?.length ?? 0), 0);
  const negCount = DIMENSIONS_ORDER.reduce((sum, d) => sum + (analysis.factors?.[d]?.negative_impact?.length ?? 0), 0);

  let nextIdx = 1;
  const infoIdx = inputRows.length > 0 || analysis.projectDescription?.trim() ? nextIdx++ : 0;
  const dimensionsIdx = nextIdx++;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 break-inside-avoid">
        {[
          { label: 'إجمالي العوامل', value: totalFactors, cls: 'border-slate-200 bg-slate-50 text-slate-700' },
          { label: 'التوجهات والمؤشرات', value: trendsCount, cls: 'border-sky-200/80 bg-sky-50/40 text-sky-700' },
          { label: 'انعكاسات إيجابية', value: posCount, cls: 'border-emerald-200/80 bg-emerald-50/40 text-emerald-700' },
          { label: 'انعكاسات سلبية', value: negCount, cls: 'border-rose-200/80 bg-rose-50/40 text-rose-700' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-xl border px-3.5 py-3 flex flex-col items-center justify-center text-center ${kpi.cls}`}
          >
            <span className="text-xl font-bold tabular-nums">{formatNumber(kpi.value)}</span>
            <span className="text-[11px] font-medium mt-0.5">{kpi.label}</span>
          </div>
        ))}
      </div>

      {infoIdx > 0 && (
        <section className="space-y-3 break-inside-avoid">
          <SectionHeading index={infoIdx} title="ملف المشروع والمدخلات" />
          <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
            {inputRows.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {inputRows.map((r) => (
                  <div key={r.label} className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                    <p className="text-[11px] font-medium text-slate-400 mb-0.5">{r.label}</p>
                    <p className="text-sm font-semibold text-slate-800">{r.value}</p>
                  </div>
                ))}
              </div>
            )}
            {analysis.projectDescription?.trim() && (
              <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                <p className="text-[11px] font-medium text-slate-400 mb-1">وصف المشروع</p>
                <p className="text-sm text-slate-700 leading-7 whitespace-pre-line">{analysis.projectDescription}</p>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <SectionHeading
          index={dimensionsIdx}
          title="أبعاد تحليل PEST الخمسة"
          subtitle="التوجهات والمؤشرات والانعكاسات الإيجابية والسلبية لكل بُعد"
          badge={`${formatNumber(totalFactors)} عامل`}
        />
        <div className="space-y-4">
          {DIMENSIONS_ORDER.map((dimKey) => {
            const meta = PEST_DIMENSION_CONFIG[dimKey];
            const dimFactors = analysis.factors?.[dimKey];
            const dimTotal = CATEGORIES_ORDER.reduce((s, c) => s + (dimFactors?.[c]?.length ?? 0), 0);
            return (
              <div key={dimKey} className={`rounded-2xl border ${meta.colors.border} bg-white overflow-hidden break-inside-avoid`}>
                <div className={`px-4 py-3 ${meta.colors.bgHeader} border-b ${meta.colors.border} flex items-center justify-between gap-2`}>
                  <div>
                    <h3 className="text-sm font-bold">{meta.title}</h3>
                    <p className="text-[11px] opacity-80">{meta.description}</p>
                  </div>
                  <span className="text-[11px] font-semibold bg-white/85 text-slate-700 px-2.5 py-0.5 rounded-full shrink-0">
                    {formatNumber(dimTotal)} بنود
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-100">
                  {CATEGORIES_ORDER.map((cat) => {
                    const list = dimFactors?.[cat] ?? [];
                    return (
                      <div key={cat} className="p-4 space-y-2">
                        <p className="text-xs font-bold text-slate-600">{CATEGORY_LABELS[cat]}</p>
                        {list.length === 0 ? (
                          <p className="text-xs text-slate-400">لا توجد بنود مسجلة.</p>
                        ) : (
                          <ul className="space-y-2">
                            {list.map((f) => (
                              <li key={f.id} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                                <span>{f.content}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

const PorterReportBody: React.FC<{
  analysis: PorterAnalysisDetail;
}> = ({ analysis }) => {
  const factorsMap = useMemo(() => forcesToFactorsMap(analysis.forces), [analysis.forces]);
  const fields: PorterFieldKey[] = ['trends', 'positiveImpacts', 'negativeImpacts'];

  const inputRows = [
    { label: 'اسم المشروع', value: analysis.projectName },
    { label: 'القطاع / النشاط', value: analysis.industry },
    { label: 'الدولة / المنطقة', value: analysis.countryRegion },
  ].filter((r) => Boolean(r.value && String(r.value).trim()));

  const trendsCount = FORCES_ORDER.reduce((s, f) => s + (factorsMap[f]?.trends?.length ?? 0), 0);
  const posCount = FORCES_ORDER.reduce((s, f) => s + (factorsMap[f]?.positiveImpacts?.length ?? 0), 0);
  const negCount = FORCES_ORDER.reduce((s, f) => s + (factorsMap[f]?.negativeImpacts?.length ?? 0), 0);
  const totalFactors = trendsCount + posCount + negCount;

  let nextIdx = 1;
  const infoIdx = inputRows.length > 0 || analysis.projectDescription?.trim() ? nextIdx++ : 0;
  const forcesIdx = nextIdx++;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 break-inside-avoid">
        {[
          { label: 'إجمالي العوامل', value: totalFactors, cls: 'border-slate-200 bg-slate-50 text-slate-700' },
          { label: 'التوجهات والمؤشرات', value: trendsCount, cls: 'border-sky-200/80 bg-sky-50/40 text-sky-700' },
          { label: 'انعكاسات إيجابية', value: posCount, cls: 'border-emerald-200/80 bg-emerald-50/40 text-emerald-700' },
          { label: 'انعكاسات سلبية', value: negCount, cls: 'border-rose-200/80 bg-rose-50/40 text-rose-700' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-xl border px-3.5 py-3 flex flex-col items-center justify-center text-center ${kpi.cls}`}
          >
            <span className="text-xl font-bold tabular-nums">{formatNumber(kpi.value)}</span>
            <span className="text-[11px] font-medium mt-0.5">{kpi.label}</span>
          </div>
        ))}
      </div>

      {infoIdx > 0 && (
        <section className="space-y-3 break-inside-avoid">
          <SectionHeading index={infoIdx} title="ملف المشروع والمدخلات" />
          <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
            {inputRows.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {inputRows.map((r) => (
                  <div key={r.label} className="rounded-xl border border-slate-200/80 bg-white p-3.5">
                    <p className="text-[11px] font-medium text-slate-400 mb-0.5">{r.label}</p>
                    <p className="text-sm font-semibold text-slate-800">{r.value}</p>
                  </div>
                ))}
              </div>
            )}
            {analysis.projectDescription?.trim() && (
              <div className="rounded-xl border border-slate-200/80 bg-white p-4">
                <p className="text-[11px] font-medium text-slate-400 mb-1">وصف المشروع</p>
                <p className="text-sm text-slate-700 leading-7 whitespace-pre-line">{analysis.projectDescription}</p>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <SectionHeading
          index={forcesIdx}
          title="تحليل قوى بورتر التنافسية الخمس"
          subtitle="أبرز التوجهات والمؤشرات والانعكاسات الإيجابية والسلبية لكل قوة تنافسية"
          badge={`${formatNumber(totalFactors)} عامل`}
        />
        <div className="space-y-4">
          {FORCES_ORDER.map((forceKey) => {
            const meta = PORTER_FORCE_CONFIG[forceKey];
            const fData = factorsMap[forceKey];
            const fTotal = fields.reduce((s, fld) => s + (fData?.[fld]?.length ?? 0), 0);
            return (
              <div key={forceKey} className={`rounded-2xl border ${meta.colors.border} bg-white overflow-hidden break-inside-avoid`}>
                <div className={`px-4 py-3 ${meta.colors.bgHeader} border-b ${meta.colors.border} flex items-center justify-between gap-2`}>
                  <div>
                    <h3 className="text-sm font-bold">{meta.title}</h3>
                    <p className="text-[11px] opacity-80">{meta.shortDesc}</p>
                  </div>
                  <span className="text-[11px] font-semibold bg-white/85 text-slate-700 px-2.5 py-0.5 rounded-full shrink-0">
                    {formatNumber(fTotal)} بنود
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-100">
                  {fields.map((fld) => {
                    const list = fData?.[fld] ?? [];
                    return (
                      <div key={fld} className="p-4 space-y-2">
                        <p className="text-xs font-bold text-slate-600">{PORTER_FIELD_LABELS[fld]}</p>
                        {list.length === 0 ? (
                          <p className="text-xs text-slate-400">لا توجد بنود مسجلة.</p>
                        ) : (
                          <ul className="space-y-2">
                            {list.map((item) => (
                              <li key={item.id} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mt-1.5 shrink-0" />
                                <span>{item.content}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default function FinalReportPage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';

  const { data: run, isLoading, isError } = useQuery({
    queryKey: ['tool-run-report', id],
    queryFn: () => getToolRun<any, any>(id),
    enabled: Boolean(id),
    staleTime: 30_000,
  });

  // جلب بيانات الخطة التشغيلية والمهام المرتبطة بالتحليل (إن وُجدت)
  const targetSheetId = run?.plan?.id || run?.id || '';
  const { data: planSheet } = useQuery({
    queryKey: ['report-plan-sheet', targetSheetId],
    queryFn: async () => {
      try {
        return await getPlanSheet(targetSheetId, {});
      } catch {
        return null;
      }
    },
    enabled: Boolean(targetSheetId),
    staleTime: 30_000,
    retry: false,
  });

  // جلب تفاصيل PEST أو Porter عند الحاجة لعرض التقرير الكامل
  const { data: pestDetail } = useQuery({
    queryKey: ['report-pest-detail', run?.id],
    queryFn: async () => {
      try {
        return await pestService.get(run!.id);
      } catch {
        return null;
      }
    },
    enabled: Boolean(run?.id && run?.toolSlug === 'pest'),
    staleTime: 30_000,
    retry: false,
  });

  const { data: porterDetail } = useQuery({
    queryKey: ['report-porter-detail', run?.id],
    queryFn: async () => {
      try {
        return await porterService.get(run!.id);
      } catch {
        return null;
      }
    },
    enabled: Boolean(run?.id && run?.toolSlug === 'porter'),
    staleTime: 30_000,
    retry: false,
  });

  const tool = run ? getToolBySlug(run.toolSlug) : undefined;
  const ToolIcon = tool?.icon ?? FileText;
  const hasPlanSection = Boolean(
    planSheet && (planSheet.rows?.length > 0 || (planSheet.summary?.totalGoals ?? 0) > 0)
  );
  const operationalGoalsCount = Number(planSheet?.summary?.totalGoals ?? 0);

  // حساب رقم قسم الخطة التشغيلية ديناميكيًا بعد أقسام SWOT
  const planSectionIndex = useMemo(() => {
    if (!run) return 1;
    if (run.toolSlug === 'swot' && run.output) {
      const out = run.output as SwotAnalysis;
      let count = 1; // مصفوفة SWOT
      if (run.input) count += 1;
      if (out.summary) count += 1;
      const hasStrat = STRATEGY_GROUPS.some((g) => (out.strategies?.[g.key] ?? []).length > 0);
      if (hasStrat) count += 1;
      if ((out.priorities ?? []).length > 0) count += 1;
      const hasGoals =
        Object.values(out.smartifiedGoals || {}).some((v) => Boolean(v && String(v).trim())) ||
        Object.values(out.traditionalGoals || {}).some((arr) => Array.isArray(arr) && arr.length > 0);
      if (hasGoals) count += 1;
      return count + 1;
    }
    return 3;
  }, [run]);

  const breadcrumbOverrides = useMemo(() => {
    const map: Record<string, string> = {
      reports: 'التقارير',
    };
    if (id && run?.title) map[id] = run.title;
    return map;
  }, [id, run?.title]);

  const editHref =
    run && tool
      ? `${getToolStartPath(tool.slug)}?run=${run.id}&returnTo=${encodeURIComponent(`/dashboard/reports/${run.id}`)}`
      : null;

  const reportCode =
    run?.toolSlug === 'swot' && run?.output?.id ? String(run.output.id) : null;
  const sourceType =
    run?.toolSlug === 'swot' && run?.output?.source
      ? run.output.source === 'ai'
        ? 'مولّد بالذكاء الاصطناعي'
        : 'مُعَد بقواعد المنصة'
      : null;

  return (
    <DashboardLayout breadcrumbOverrides={breadcrumbOverrides}>
      <Head>
        <title>{run?.title ? `${run.title} - التقرير النهائي الشامل` : 'التقرير النهائي'} - Enterplan</title>
      </Head>

      {/* شريط الإجراءات العلوي — يُخفى عند الطباعة */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard/Reports"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-blue transition-colors"
        >
          <ArrowRight size={16} />
          <span>العودة إلى التقارير</span>
        </Link>

        {run && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/dashboard/plans/${run.plan?.id || run.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors"
            >
              <Briefcase size={15} />
              <span>فتح الخطة التشغيلية</span>
            </Link>
            {editHref && (
              <Link
                href={editHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors"
              >
                <ExternalLink size={15} />
                <span>فتح في وضع التعديل</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-blue hover:bg-brand-blue-hover text-white px-4 py-2 text-xs sm:text-sm font-bold shadow-sm transition-colors"
            >
              <Printer size={15} />
              <span>طباعة / حفظ PDF</span>
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 text-brand-blue animate-spin" />
          <p className="text-sm text-slate-500 font-medium">جارٍ تجهيز التقرير النهائي الشامل...</p>
        </div>
      ) : isError || !run ? (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-6 flex items-center gap-3">
          <AlertCircle size={20} className="shrink-0" />
          <p className="text-sm font-medium">
            تعذّر العثور على هذا التقرير أو ليس لديك صلاحية لعرضه.
          </p>
        </div>
      ) : (
        <article className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 sm:p-9 space-y-9 print:border-0 print:shadow-none print:p-0">
          {/* ترويسة التقرير الرسمية */}
          <header className="border-b border-slate-200 pb-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                    tool
                      ? `${tool.accent.bg} ${tool.accent.border} ${tool.accent.text}`
                      : 'bg-brand-blue-light border-brand-blue-border text-brand-blue'
                  }`}
                >
                  <ToolIcon size={24} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-xs font-semibold text-brand-blue">
                      تقرير نهائي شامل · {tool?.name ?? run.toolSlug}
                    </span>
                    {reportCode && (
                      <span className="text-[11px] font-mono font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                        {reportCode}
                      </span>
                    )}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                    {run.title}
                  </h1>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <EnterplanLogo size={20} />
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                  نسخة قراءة وطباعة شاملة
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 flex items-center gap-2 text-xs">
                <Calendar size={14} className="text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">تاريخ الإنشاء</p>
                  <p className="font-semibold text-slate-700 truncate">
                    {formatDate(run.createdAt, { year: 'numeric', month: 'short', day: 'numeric' })}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 flex items-center gap-2 text-xs">
                <Clock size={14} className="text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">آخر تحديث</p>
                  <p className="font-semibold text-slate-700 truncate">
                    {formatDate(run.updatedAt || run.createdAt, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 flex items-center gap-2 text-xs">
                <User size={14} className="text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">أعدّه</p>
                  <p className="font-semibold text-slate-700 truncate">{run.user?.name || '—'}</p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 flex items-center gap-2 text-xs">
                {run.plan?.name ? (
                  <Briefcase size={14} className="text-emerald-600 shrink-0" />
                ) : (
                  <Building2 size={14} className="text-slate-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[10px] text-slate-400">
                    {run.plan?.name ? 'الخطة المرتبطة' : 'القسم'}
                  </p>
                  <p className="font-semibold text-slate-700 truncate">
                    {run.plan?.name ||
                      (run.department?.name && run.department.name.trim() !== '—'
                        ? run.department.name
                        : 'غير محدد')}
                  </p>
                </div>
              </div>
            </div>

            {sourceType && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                  <Compass size={12} className="text-slate-400" />
                  المصدر: {sourceType}
                </span>
                {run.department?.name && run.department.name.trim() !== '—' && run.plan?.name && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200">
                    <Layers size={12} className="text-slate-400" />
                    قسم: {run.department.name}
                  </span>
                )}
                {hasPlanSection && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <Users size={12} />
                    يشمل تفاصيل الخطة التشغيلية والمهام
                  </span>
                )}
              </div>
            )}
          </header>

          {/* جسم التقرير بحسب نوع الأداة */}
          {run.toolSlug === 'swot' && run.output ? (
            <SwotReportBody
              output={run.output as SwotAnalysis}
              input={(run.input as Partial<SwotInput>) ?? null}
              hasPlanSection={hasPlanSection}
              operationalGoalsCount={operationalGoalsCount}
            />
          ) : run.toolSlug === 'pest' && pestDetail ? (
            <PestReportBody analysis={pestDetail} />
          ) : run.toolSlug === 'porter' && porterDetail ? (
            <PorterReportBody analysis={porterDetail} />
          ) : (
            <GenericReportBody output={run.output} input={run.input} summary={run.summary} />
          )}

          {/* قسم الخطة التشغيلية والمهام التنفيذية (إن وُجدت) */}
          {hasPlanSection && (
            <OperationalPlanSection sheet={planSheet} sectionIndex={planSectionIndex} />
          )}

          {/* تذييل التقرير */}
          <footer className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>صادر عن منصة Enterplan — تقرير نهائي شامل للقراءة والطباعة</span>
            <span>
              تاريخ الإصدار:{' '}
              {formatDate(new Date().toISOString(), {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </span>
          </footer>
        </article>
      )}
    </DashboardLayout>
  );
}
