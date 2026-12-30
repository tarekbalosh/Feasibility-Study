import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import {
  X,
  Star,
  Send,
  Loader2,
  CheckCircle2,
  MessageSquareHeart,
  Sparkles,
  Lightbulb,
  Bug,
  MessageCircle,
  type LucideIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/lib/axios';
import { useWorkspace } from '@/context/WorkspaceContext';

export type FeedbackCategory = 'general' | 'improvement' | 'feature' | 'bug';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'سيء جداً — يحتاج عملاً كبيراً',
  2: 'مقبول — هناك أمور تحتاج تحسيناً',
  3: 'جيد — تجربة مرضية',
  4: 'جيد جداً — أعجبتني المنصة',
  5: 'ممتاز! تجربة رائعة',
};

const CATEGORIES: Array<{
  key: FeedbackCategory;
  label: string;
  icon: LucideIcon;
}> = [
  { key: 'general', label: 'تقييم عام', icon: MessageCircle },
  { key: 'improvement', label: 'اقتراح تحسين', icon: Sparkles },
  { key: 'feature', label: 'طلب ميزة جديدة', icon: Lightbulb },
  { key: 'bug', label: 'الإبلاغ عن مشكلة', icon: Bug },
];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const router = useRouter();
  const { workspace } = useWorkspace();

  const [rating, setRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [comment, setComment] = useState('');
  const [suggestions, setSuggestions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, submitting, onClose]);

  const resetForm = () => {
    setRating(0);
    setHoveredRating(0);
    setCategory('general');
    setComment('');
    setSuggestions('');
    setError(null);
    setSubmitted(false);
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError('يرجى اختيار تقييم من 1 إلى 5 نجوم أولاً.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await apiClient.post('/feedback', {
        rating,
        category,
        comment: comment.trim() || undefined,
        suggestions: suggestions.trim() || undefined,
        pagePath: router.asPath,
        workspaceId: workspace?.id,
      });

      setSubmitted(true);
      toast.success('شكراً لمشاركتنا رأيك! تم استلام تقييمك بنجاح.');
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.response?.data?.message ||
        'تعذّر إرسال تقييمك حالياً. يرجى المحاولة مرة أخرى.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const activeRating = hoveredRating || rating;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="شاركنا رأيك وتقييمك"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] transition-opacity"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative z-10 w-full max-w-[440px] bg-surface rounded-2xl border border-slate-200/90 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.22)] overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[90dvh] flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-surface-subtle/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-blue-light text-brand-blue border border-brand-blue-border flex items-center justify-center shrink-0">
              <MessageSquareHeart size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-ink leading-tight">
                شاركنا رأيك وتقييمك
              </h3>
              <p className="text-xs text-ink-secondary mt-0.5">
                ملاحظاتك تساعدنا على تطوير المنصة لتناسب احتياجاتك بشكل أفضل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق النافذة"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 inline-flex items-center justify-center p-1.5 rounded-lg text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        {submitted ? (
          <div className="p-8 text-center flex flex-col items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
              <CheckCircle2 size={30} />
            </div>
            <h4 className="text-lg font-bold text-ink">شكراً لك على وقتك!</h4>
            <p className="text-sm text-ink-secondary max-w-sm leading-relaxed">
              تم استلام تقييمك ومقترحاتك بنجاح، وسيقوم فريق المنصة بمراجعتها للعمل على تحسين تجربتك.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-3 px-6 py-2.5 rounded-xl bg-brand-blue hover:bg-brand-blue-hover text-white text-sm font-semibold transition-colors shadow-sm"
            >
              إغلاق
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-5 overflow-y-auto flex-1">
            {/* 1. Star Rating */}
            <div className="rounded-xl border border-line bg-surface-subtle/50 p-4 text-center space-y-2.5">
              <label className="text-sm font-bold text-ink block">
                كيف تقيّم تجربتك العامة مع المنصة؟ <span className="text-red-500">*</span>
              </label>
              <div
                className="flex items-center justify-center gap-2"
                onMouseLeave={() => setHoveredRating(0)}
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const filled = star <= activeRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => {
                        setRating(star);
                        if (error) setError(null);
                      }}
                      onMouseEnter={() => setHoveredRating(star)}
                      aria-label={`تقييم ${star} من 5 نجوم`}
                      className="p-1.5 rounded-lg transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
                    >
                      <Star
                        size={30}
                        className={`transition-colors ${
                          filled
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 hover:text-amber-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <p className="text-xs font-semibold text-brand-blue min-h-[18px]">
                {activeRating > 0 ? RATING_LABELS[activeRating] : 'اضغط على النجوم لاختيار تقييمك'}
              </p>
            </div>

            {/* 2. Category */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-ink block">نوع الملاحظة</label>
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
                {CATEGORIES.map((item) => {
                  const Icon = item.icon;
                  const isSelected = category === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setCategory(item.key)}
                      className={`min-h-[44px] sm:min-h-0 flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all text-start ${
                        isSelected
                          ? 'bg-brand-blue-light border-brand-blue text-brand-blue shadow-xs'
                          : 'bg-surface border-line text-ink-secondary hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      <Icon size={15} className="shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. General Opinion */}
            <div className="space-y-1.5">
              <label htmlFor="feedback-comment" className="text-xs font-bold text-ink block">
                رأيك عن المنصة (اختياري)
              </label>
              <textarea
                id="feedback-comment"
                rows={3}
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="أخبرنا بما أعجبك في المنصة أو كيف ساعدتك في عملك..."
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 resize-none"
              />
            </div>

            {/* 4. Improvements / New Features */}
            <div className="space-y-1.5">
              <label htmlFor="feedback-suggestions" className="text-xs font-bold text-ink block">
                ما هي الأمور التي تقترح تحسينها أو إضافتها؟ (اختياري)
              </label>
              <textarea
                id="feedback-suggestions"
                rows={3}
                maxLength={2000}
                value={suggestions}
                onChange={(e) => setSuggestions(e.target.value)}
                placeholder="مثال: ميزة جديدة تحتاجها، تحسين في واجهة معينة، أداة تخطيط إضافية..."
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 resize-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
              >
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-line">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="min-h-[44px] sm:min-h-0 px-4 py-2.5 rounded-xl border border-line text-xs font-semibold text-ink-secondary hover:bg-surface-subtle transition-colors disabled:opacity-50"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={submitting || rating === 0}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-blue hover:bg-brand-blue-hover text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>جارٍ الإرسال...</span>
                  </>
                ) : (
                  <>
                    <Send size={15} />
                    <span>إرسال التقييم</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default FeedbackModal;
