import React from 'react';
import Link from 'next/link';
import {
  FileText,
  Edit2,
  Trash2,
  AlertCircle,
  Calendar,
  DollarSign,
  Building2,
  Briefcase,
  Cpu,
  Wrench,
  BarChart3,
  Eye,
  MapPin,
  Clock,
  ChevronLeft,
  ArrowLeft,
} from 'lucide-react';
import { formatDate as formatLatnDate, formatNumber } from '@/utils/formatters';
import { useEnabledTools } from '@/hooks/useEnabledTools';

const industryConfig: Record<string, { icon: any; gradient: string; accent: string; bg: string; label: string }> = {
  'تجاري': {
    icon: Briefcase,
    gradient: 'from-blue-500 to-indigo-600',
    accent: 'text-blue-600',
    bg: 'bg-blue-50',
    label: 'تجاري',
  },
  'صناعي': {
    icon: Building2,
    gradient: 'from-amber-500 to-orange-600',
    accent: 'text-amber-600',
    bg: 'bg-amber-50',
    label: 'صناعي',
  },
  'خدمي': {
    icon: Wrench,
    gradient: 'from-emerald-500 to-teal-600',
    accent: 'text-emerald-600',
    bg: 'bg-emerald-50',
    label: 'خدمي',
  },
  'تقني': {
    icon: Cpu,
    gradient: 'from-violet-500 to-purple-600',
    accent: 'text-violet-600',
    bg: 'bg-violet-50',
    label: 'تقني',
  },
  'آخر': {
    icon: BarChart3,
    gradient: 'from-rose-500 to-pink-600',
    accent: 'text-rose-600',
    bg: 'bg-rose-50',
    label: 'آخر',
  },
};

const getIndustryConfig = (industry: string) => {
  return industryConfig[industry] || industryConfig['آخر'];
};

const formatCurrencyCompact = (amount: number) => {
  if (amount >= 1000000) {
    return `${(amount / 1000000).toFixed(1)}M`;
  }
  if (amount >= 1000) {
    return `${(amount / 1000).toFixed(0)}K`;
  }
  return formatNumber(amount);
};

const formatDate = (date: string | Date) => {
  return formatLatnDate(date, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const getRelativeTime = (date: string | Date) => {
  const now = new Date();
  const d = new Date(date);
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'اليوم';
  if (diffDays === 1) return 'أمس';
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  if (diffDays < 30) return `منذ ${Math.floor(diffDays / 7)} أسابيع`;
  if (diffDays < 365) return `منذ ${Math.floor(diffDays / 30)} أشهر`;
  return `منذ ${Math.floor(diffDays / 365)} سنوات`;
};

export interface ProjectCardProps {
  project: any;
  onDelete?: (id: string) => void;
  index: number;
  isDraft?: boolean;
  onSaveDraft?: () => void;
  isSavingDraft?: boolean;
  variant?: 'project' | 'plan';
}

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  onDelete,
  index,
  isDraft = false,
  variant = 'project',
}) => {
  const isPlanVariant = variant === 'plan';

  let config = getIndustryConfig(project.industry);
  if (isDraft) {
    config = { icon: FileText, gradient: 'from-slate-400 to-gray-500', accent: 'text-slate-600', bg: 'bg-slate-100', label: 'مسودة غير محفوظة' };
  } else if (project.status && project.status !== 'غير محدد') {
    const isExcellent = typeof project.status === 'string' && project.status.includes('ممتاز');
    const isGood = typeof project.status === 'string' && project.status.includes('جيد');

    if (isExcellent) {
      config = {
        ...config,
        gradient: 'from-blue-500 to-indigo-600',
        accent: 'text-blue-600',
        bg: 'bg-blue-50',
      };
    } else if (isGood) {
      config = {
        ...config,
        gradient: 'from-emerald-500 to-teal-600',
        accent: 'text-emerald-600',
        bg: 'bg-emerald-50',
      };
    } else {
      config = {
        ...config,
        gradient: 'from-rose-500 to-red-600',
        accent: 'text-rose-600',
        bg: 'bg-rose-50',
      };
    }
  }

  const IndustryIcon = config.icon;
  const { isToolEnabled } = useEnabledTools();
  const feasibilityDisabled = !isToolEnabled('feasibility-study');

  return (
    <div
      className={`group relative bg-white rounded-2xl border ${isDraft ? 'border-dashed border-gray-300' : 'border-gray-100'} overflow-hidden transition-all duration-500 hover:shadow-xl hover:shadow-blue-100/50 hover:-translate-y-1 flex flex-col`}
      style={{ animationDelay: `${index * 80}ms` }}
    >
      {/* ── Gradient Top Strip ──────────────────────────── */}
      <div className={`h-1.5 bg-gradient-to-l ${config.gradient}`} />

      {/* ── Card Body ──────────────────────────────────── */}
      <div className="p-5 pb-4 flex-1">
        {/* Header Row */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className={`shrink-0 w-11 h-11 rounded-xl ${config.bg} flex items-center justify-center transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}>
              <IndustryIcon size={20} className={config.accent} />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-gray-900 truncate leading-snug" title={project.name}>
                {project.name}
              </h3>
              <div className="flex items-center gap-1.5 mt-1">
                <Clock size={12} className="text-gray-400 shrink-0" />
                <span className="text-xs text-gray-400">
                  {isDraft ? 'الآن' : getRelativeTime(project.createdAt || Date.now())}
                </span>
              </div>
            </div>
          </div>

          {/* Actions (Hidden for draft and hidden in plan variant) */}
          {!isPlanVariant && !isDraft && onDelete && !feasibilityDisabled && (
            <div className="flex items-center gap-1 shrink-0 mr-1 transition-opacity">
              <Link
                href={`/tools/feasibility-study/start?edit=${project.id}`}
                className="p-1.5 rounded-lg text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 transition-colors group-hover:text-gray-400"
                title="تعديل المشروع"
              >
                <Edit2 size={16} />
              </Link>
              <button
                onClick={() => onDelete(project.id)}
                className="p-1.5 rounded-lg text-gray-300 hover:text-red-600 hover:bg-red-50 transition-colors group-hover:text-gray-400"
                title="حذف المشروع"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
          {feasibilityDisabled && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
              الأداة معطلة
            </span>
          )}
          {!isPlanVariant && isDraft && (
            <div className="flex items-center gap-2">
              {onDelete && (
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(project.id); }}
                  className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                  title="حذف المسودة"
                >
                  <Trash2 size={18} />
                </button>
              )}
              <span className="shrink-0 px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-lg flex items-center gap-1 border border-amber-200">
                <AlertCircle size={12} />
                مسودة
              </span>
            </div>
          )}
        </div>

        {/* ── Info Chips ───────────────────────────────── */}
        <div className="flex flex-wrap gap-2 mb-4">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${config.bg} ${config.accent}`}>
            <IndustryIcon size={12} />
            {isDraft ? 'مشروع مؤقت' : config.label}
          </span>

          {project.targetCapital && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600">
              <DollarSign size={12} />
              {formatCurrencyCompact(project.targetCapital)} ر.س
            </span>
          )}

          {!isDraft && project.location && project.location !== 'غير محدد' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-gray-50 text-gray-500">
              <MapPin size={12} />
              {project.location}
            </span>
          )}
        </div>

        {/* ── Date Info ────────────────────────────────── */}
        {!isDraft && (
          <div className="flex items-center gap-2 text-xs text-gray-400 mb-1">
            <Calendar size={13} />
            <span>{formatDate(project.createdAt || Date.now())}</span>
          </div>
        )}
      </div>

      {/* ── Card Footer ────────────────────────────────── */}
      <div className={`border-t border-gray-100 bg-gradient-to-l ${isDraft ? 'from-amber-50/50 to-white' : 'from-gray-50/80 to-white'} px-5 py-3`}>
        {isPlanVariant ? (
          <Link
            href={`/dashboard/plans/${project.id}?source=project`}
            className="flex items-center justify-center gap-1.5 w-full rounded-xl bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700"
          >
            فتح الخطة
            <ArrowLeft className="w-4 h-4" />
          </Link>
        ) : isDraft ? (
          <div className="flex items-center justify-center w-full">
            <Link
              href="/tools/feasibility-study/start"
              className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-slate-700 bg-slate-200/60 hover:bg-slate-200 px-4 py-2.5 rounded-lg transition-colors"
            >
              <Edit2 size={16} />
              إكمال التعديل لإتمام الحفظ
            </Link>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <Link
              href={`/tools/feasibility-study/start?edit=${project.id}`}
              className={`flex items-center gap-2 text-sm font-semibold ${config.accent} hover:opacity-80 transition-opacity`}
            >
              <Eye size={16} />
              عرض التفاصيل
              <ChevronLeft size={14} className="transition-transform group-hover:-translate-x-1" />
            </Link>

            <Link href="/dashboard/Reports" className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors">
              <FileText size={14} />
              التقرير
            </Link>
          </div>
        )}
      </div>

      {!isDraft && (
        <div className={`absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none bg-gradient-to-br ${config.gradient} mix-blend-soft-light`} style={{ opacity: 0 }} />
      )}
    </div>
  );
};

export const ProjectCardSkeleton: React.FC<{ index: number }> = ({ index }) => (
  <div
    className="bg-white rounded-2xl border border-gray-100 overflow-hidden animate-pulse"
    style={{ animationDelay: `${index * 100}ms` }}
  >
    <div className="h-1.5 bg-gray-200" />
    <div className="p-5 pb-4">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-11 h-11 rounded-xl bg-gray-100" />
        <div className="flex-1 space-y-2">
          <div className="h-4 bg-gray-100 rounded-lg w-3/4" />
          <div className="h-3 bg-gray-50 rounded-lg w-1/3" />
        </div>
      </div>
      <div className="flex gap-2 mb-4">
        <div className="h-7 bg-gray-100 rounded-lg w-16" />
        <div className="h-7 bg-gray-100 rounded-lg w-20" />
      </div>
      <div className="h-3 bg-gray-50 rounded-lg w-2/5" />
    </div>
    <div className="border-t border-gray-100 bg-gray-50/50 px-5 py-3">
      <div className="flex justify-between">
        <div className="h-5 bg-gray-100 rounded-lg w-24" />
        <div className="h-7 bg-gray-100 rounded-lg w-16" />
      </div>
    </div>
  </div>
);
