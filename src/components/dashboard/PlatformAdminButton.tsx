import React from 'react';
import { ShieldCheck, ArrowUpLeft, ChevronLeft, Loader2 } from 'lucide-react';
import { usePlatformAdmin } from '@/hooks/usePlatformAdmin';

interface PlatformAdminButtonProps {
  variant?: 'header' | 'sidebar' | 'dropdown';
  onBeforeNavigate?: () => void;
}

/**
 * زر «الانتقال إلى لوحة تحكم المنصة» — يظهر حصراً للحسابات المصرّح لها
 * كمسؤولي منصة، ولا يظهر مطلقاً لبقية المستخدمين.
 * مطابق بصرياً لزر «الانتقال إلى مساحة العمل» بألوان الهوية البصرية للمنتج.
 */
export const PlatformAdminButton: React.FC<PlatformAdminButtonProps> = ({
  variant = 'header',
  onBeforeNavigate,
}) => {
  const { isPlatformAdmin, isEntering, enterPlatformDashboard } = usePlatformAdmin();

  if (!isPlatformAdmin) return null;

  const handleClick = () => {
    onBeforeNavigate?.();
    void enterPlatformDashboard();
  };

  if (variant === 'sidebar') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isEntering}
        className="flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] lg:min-h-0 w-full rounded-lg text-brand-blue hover:bg-brand-blue-light transition-colors font-semibold text-sm disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/25"
      >
        <span className="truncate">الانتقال إلى لوحة إدارة المنصة</span>
        {isEntering ? (
          <Loader2 size={17} className="animate-spin shrink-0" />
        ) : (
          <ArrowUpLeft size={17} className="shrink-0" />
        )}
      </button>
    );
  }

  if (variant === 'dropdown') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={isEntering}
        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-brand-blue-light/60 text-brand-blue transition-colors group text-right disabled:opacity-60"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-brand-blue-light text-brand-blue border border-brand-blue/20 flex items-center justify-center group-hover:bg-brand-blue group-hover:text-white transition-colors shrink-0">
            {isEntering ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={15} />}
          </div>
          <div className="min-w-0">
            <span className="block text-xs font-bold text-brand-blue truncate">
              الانتقال إلى لوحة إدارة المنصة
            </span>
            <span className="block text-[10px] text-ink-secondary truncate">
              لوحة الإدارة العامة للمنصة
            </span>
          </div>
        </div>
        <ChevronLeft
          size={13}
          className="text-brand-blue/50 group-hover:text-brand-blue group-hover:-translate-x-0.5 transition-all shrink-0"
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isEntering}
      title="الانتقال إلى لوحة إدارة المنصة"
      aria-label="الانتقال إلى لوحة إدارة المنصة"
      className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full bg-brand-blue-light hover:bg-brand-blue text-brand-blue hover:text-white border border-brand-blue/25 hover:border-brand-blue text-xs font-bold transition-colors shrink-0 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/30"
    >
      <span className="hidden lg:inline">الانتقال إلى لوحة إدارة المنصة</span>
      <span className="hidden sm:inline lg:hidden">لوحة إدارة المنصة</span>
      <span className="sm:hidden">إدارة المنصة</span>
      {isEntering ? (
        <Loader2 size={15} className="animate-spin shrink-0" />
      ) : (
        <ArrowUpLeft size={15} className="shrink-0" />
      )}
    </button>
  );
};

export default PlatformAdminButton;
