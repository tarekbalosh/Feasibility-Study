import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { autoUpdate, computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import { Check, ChevronDown, Plus, Undo2 } from 'lucide-react';
import {
  useSourceFilterConfig,
  cleanCustomSourceText,
  deduplicateCustomSources,
} from '@/components/ui/filters';
import { formatNumber } from '@/utils/formatters';

export const CUSTOM_SOURCE_MAX_LENGTH = 60;
const CUSTOM_NEW_KEY = '__custom_new__';

export interface SourceSelectProps {
  /** القيمة الحالية: 'management' | 'kpi' | '<toolSlug>' | 'custom' | '' */
  source: string;
  /** اسم المرجع المخصص عندما تكون القيمة 'custom' */
  customLabel: string;
  /** هل الحقل حالياً في وضع الإدخال النصي المضمن للمرجع المخصص */
  isCustomInput: boolean;
  /** استدعاء عند تغيير الاختيار أو نص المرجع المخصص */
  onChange: (next: {
    source: string;
    customLabel: string;
    isCustomInput: boolean;
  }) => void;
  /** مراجع مخصصة إضافية أُضيفت خلال الجلسة (مثلاً عبر «حفظ وإضافة هدف آخر») */
  extraCustomSources?: string[];
  label?: string;
  required?: boolean;
  error?: string;
  disabled?: boolean;
  id?: string;
  /** ضبط تركيز تلقائي عند التحويل إلى وضع الإدخال النصي */
  autoFocusCustom?: boolean;
}

interface FlatOptionItem {
  key: string;
  value: string;
  label: string;
  kind: 'core' | 'tool' | 'saved-custom' | 'custom-new';
}

/**
 * مكوّن موحّد لحقل «مرجع الهدف» (SourceSelect):
 * - يُرسم عبر Portal في document.body بتموضع Floating UI (flip تلقائي + max-height ديناميكي) فلا يُقص بحدود النافذة.
 * - خيار «أخرى (إضافة مرجع مخصص)» مثبّت دائماً في أسفل القائمة (sticky footer) دون الحاجة للتمرير.
 * - عند اختيار «أخرى» يتحول نفس الحقل في مكانه إلى حقل إدخال نصي جاهز للكتابة مع زر «العودة إلى القائمة» وعدّاد 60 حرفاً.
 */
export const SourceSelect: React.FC<SourceSelectProps> = ({
  source,
  customLabel,
  isCustomInput,
  onChange,
  extraCustomSources = [],
  label = 'مرجع الهدف *',
  required = true,
  error,
  disabled = false,
  id: propId,
  autoFocusCustom = true,
}) => {
  const generatedId = useId();
  const baseId = propId || generatedId;
  const listboxId = `${baseId}-listbox`;

  const { options: sourceOptions, customSources: workspaceCustomSources } = useSourceFilterConfig({
    includeCustomOption: false,
  });

  const savedCustomSources = useMemo(
    () => deduplicateCustomSources([...workspaceCustomSources, ...extraCustomSources]),
    [workspaceCustomSources, extraCustomSources]
  );

  const builtinOptions = useMemo(
    () => sourceOptions.filter((o) => o.value !== 'custom' && !o.value.startsWith('custom:')),
    [sourceOptions]
  );

  // القائمة المسطّحة المتتالية دون عناوين تجميع أو فواصل داخلية (مع الخيار الثابت «أخرى» في النهاية)
  const flatOptions = useMemo<FlatOptionItem[]>(() => {
    const items: FlatOptionItem[] = [];
    builtinOptions.forEach((opt) =>
      items.push({
        key: opt.value,
        value: opt.value,
        label: opt.label,
        kind: opt.value === 'management' || opt.value === 'kpi' ? 'core' : 'tool',
      })
    );
    savedCustomSources.forEach((lbl) =>
      items.push({ key: `custom:${lbl}`, value: `custom:${lbl}`, label: lbl, kind: 'saved-custom' })
    );
    items.push({
      key: CUSTOM_NEW_KEY,
      value: CUSTOM_NEW_KEY,
      label: 'أخرى (إضافة مرجع مخصص)',
      kind: 'custom-new',
    });
    return items;
  }, [builtinOptions, savedCustomSources]);

  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [floatingStyles, setFloatingStyles] = useState<React.CSSProperties>({
    position: 'fixed',
    top: 0,
    left: 0,
    visibility: 'hidden',
  });
  const [scrollMaxHeight, setScrollMaxHeight] = useState<number>(320);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const floatingRef = useRef<HTMLDivElement>(null);
  const scrollListRef = useRef<HTMLDivElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const shouldFocusCustomRef = useRef(false);

  // الاحتفاظ بالاختيار السابق قبل التحويل إلى الإدخال النصي لاستعادته عند العودة للقائمة
  const prevSelectionRef = useRef<{ source: string; customLabel: string } | null>(null);

  // القيمة المختارة الحالية بصيغة مطابقة لـ flatOptions
  const activeOptionKey = useMemo(() => {
    if (isCustomInput) return CUSTOM_NEW_KEY;
    if (source === 'custom' && customLabel.trim()) {
      const cleaned = cleanCustomSourceText(customLabel);
      const existing = savedCustomSources.find((s) => s.toLowerCase() === cleaned.toLowerCase());
      return `custom:${existing || cleaned}`;
    }
    return source;
  }, [isCustomInput, source, customLabel, savedCustomSources]);

  const selectedDisplayLabel = useMemo(() => {
    if (source === 'custom' && customLabel.trim()) {
      return cleanCustomSourceText(customLabel);
    }
    const found = builtinOptions.find((o) => o.value === source);
    return found?.label || '';
  }, [source, customLabel, builtinOptions]);

  // التحقق من مطابقة النص المكتوب لمرجع موجود مسبقاً (غير حساس لحالة الأحرف والمسافات)
  const duplicateSuggestion = useMemo(() => {
    if (!isCustomInput) return null;
    const cleaned = cleanCustomSourceText(customLabel);
    if (!cleaned) return null;
    const lower = cleaned.toLowerCase();

    const matchedBuiltin = builtinOptions.find(
      (o) => o.label.trim().toLowerCase() === lower
    );
    if (matchedBuiltin) {
      return {
        label: matchedBuiltin.label,
        source: matchedBuiltin.value,
        customLabel: '',
        isBuiltin: true,
      };
    }

    const matchedSaved = savedCustomSources.find((s) => s.toLowerCase() === lower);
    if (matchedSaved) {
      return {
        label: matchedSaved,
        source: 'custom',
        customLabel: matchedSaved,
        isBuiltin: false,
      };
    }

    return null;
  }, [isCustomInput, customLabel, builtinOptions, savedCustomSources]);

  // تموضع القائمة عبر Floating UI (flip تلقائي + ضبط max-height حسب المساحة المتاحة)
  useEffect(() => {
    if (!isOpen || !triggerRef.current || !floatingRef.current) return;

    const referenceEl = triggerRef.current;
    const floatingEl = floatingRef.current;

    const updatePosition = () => {
      computePosition(referenceEl, floatingEl, {
        strategy: 'fixed',
        placement: 'bottom-end',
        middleware: [
          offset(6),
          flip({ padding: 12, fallbackPlacements: ['top-end', 'bottom-start', 'top-start'] }),
          shift({ padding: 12 }),
          size({
            padding: 12,
            apply({ rects, availableHeight }) {
              const targetWidth = Math.max(rects.reference.width, 220);
              // حجز ~52px لتذييل خيار «أخرى» الثابت؛ الارتفاع الافتراضي يتسع لكل الخيارات بدون تمرير
              const maxTotal = Math.max(160, Math.min(availableHeight - 8, 440));
              setScrollMaxHeight(Math.max(100, maxTotal - 54));
              setFloatingStyles((prev) => ({
                ...prev,
                width: `${targetWidth}px`,
                maxWidth: 'calc(100vw - 24px)',
              }));
            },
          }),
        ],
      }).then(({ x, y }) => {
        setFloatingStyles((prev) => ({
          ...prev,
          position: 'fixed',
          left: `${Math.round(x)}px`,
          top: `${Math.round(y)}px`,
          visibility: 'visible',
        }));
      });
    };

    const cleanup = autoUpdate(referenceEl, floatingEl, updatePosition);
    return cleanup;
  }, [isOpen, flatOptions.length]);

  // إغلاق القائمة عند النقر خارج الزر والقائمة أو الضغط على Escape دون إغلاق النافذة الأب
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || floatingRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleGlobalEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        window.setTimeout(() => triggerRef.current?.focus(), 0);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleGlobalEscape, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleGlobalEscape, true);
    };
  }, [isOpen]);

  // تهيئة الفهرس المظلل عند فتح القائمة
  useEffect(() => {
    if (isOpen) {
      const idx = flatOptions.findIndex((item) => item.key === activeOptionKey);
      setHighlightedIndex(idx >= 0 ? idx : 0);
    } else {
      setHighlightedIndex(-1);
    }
  }, [isOpen, flatOptions, activeOptionKey]);

  // تمرير الخيار المظلل داخل منطقة التمرير عند التنقل بالأسهم
  useEffect(() => {
    if (!isOpen || highlightedIndex < 0 || !scrollListRef.current) return;
    const el = scrollListRef.current.querySelector(
      `[data-source-opt-index="${highlightedIndex}"]`
    ) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, highlightedIndex]);

  // ضبط التركيز التلقائي عند التحول إلى حقل الإدخال النصي
  useEffect(() => {
    if (!isCustomInput) return;
    if (!autoFocusCustom && !shouldFocusCustomRef.current) return;
    shouldFocusCustomRef.current = false;
    const timer = window.setTimeout(() => {
      const input = customInputRef.current;
      if (input) {
        input.focus();
        const len = input.value.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          // تجاهل
        }
      }
    }, 15);
    return () => window.clearTimeout(timer);
  }, [isCustomInput, autoFocusCustom]);

  const handleSelectItem = useCallback(
    (item: FlatOptionItem) => {
      setIsOpen(false);

      if (item.kind === 'custom-new') {
        // حفظ القيمة السابقة قبل التحويل إلى حقل نصي وضبط التركيز التلقائي دائماً عند التحويل
        if (source) {
          prevSelectionRef.current = { source, customLabel };
        }
        shouldFocusCustomRef.current = true;
        onChange({
          source: 'custom',
          customLabel: '',
          isCustomInput: true,
        });
        return;
      }

      if (item.kind === 'saved-custom') {
        const lbl = item.label;
        prevSelectionRef.current = { source: 'custom', customLabel: lbl };
        onChange({
          source: 'custom',
          customLabel: lbl,
          isCustomInput: false,
        });
        window.setTimeout(() => triggerRef.current?.focus(), 0);
        return;
      }

      prevSelectionRef.current = { source: item.value, customLabel: '' };
      onChange({
        source: item.value,
        customLabel: '',
        isCustomInput: false,
      });
      window.setTimeout(() => triggerRef.current?.focus(), 0);
    },
    [source, customLabel, onChange]
  );

  // العودة من حقل الإدخال النصي إلى القائمة المنسدلة مع استعادة الاختيار السابق (أو التفريغ إن لم يوجد)
  const handleReturnToList = useCallback(() => {
    const prev = prevSelectionRef.current;
    if (prev && prev.source && !(prev.source === 'custom' && !prev.customLabel.trim())) {
      onChange({
        source: prev.source,
        customLabel: prev.customLabel,
        isCustomInput: false,
      });
    } else {
      onChange({
        source: '',
        customLabel: '',
        isCustomInput: false,
      });
    }
    window.setTimeout(() => triggerRef.current?.focus(), 15);
  }, [onChange]);

  // تثبيت قيمة حقل الإدخال النصي عند Enter دون إرسال النموذج
  const handleCustomInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleReturnToList();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const cleaned = cleanCustomSourceText(customLabel);
      if (!cleaned) return;

      if (duplicateSuggestion) {
        prevSelectionRef.current = {
          source: duplicateSuggestion.source,
          customLabel: duplicateSuggestion.customLabel,
        };
        onChange({
          source: duplicateSuggestion.source,
          customLabel: duplicateSuggestion.customLabel,
          isCustomInput: false,
        });
        window.setTimeout(() => triggerRef.current?.focus(), 15);
        return;
      }

      onChange({
        source: 'custom',
        customLabel: cleaned,
        isCustomInput: true,
      });
      customInputRef.current?.blur();
    }
  };

  // التنقل بلوحة المفاتيح للقائمة المنسدلة (يشمل الخيار الثابت «أخرى» في الأسفل)
  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev < flatOptions.length - 1 ? prev + 1 : 0));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : flatOptions.length - 1));
        break;
      case 'Home':
        e.preventDefault();
        setHighlightedIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setHighlightedIndex(flatOptions.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < flatOptions.length) {
          handleSelectItem(flatOptions[highlightedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
        break;
      case 'Tab':
        setIsOpen(false);
        break;
      default:
        break;
    }
  };

  const selectableListOptions = flatOptions.slice(0, -1);
  const customNewIndex = flatOptions.length - 1;

  const portalMenu =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={floatingRef}
            id={listboxId}
            role="listbox"
            aria-label="مرجع الهدف"
            dir="rtl"
            style={floatingStyles}
            className="z-[120] flex flex-col bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          >
            {/* قائمة الخيارات المتتالية المباشرة دون عناوين فرعية أو فواصل رمادية */}
            <div
              ref={scrollListRef}
              style={{ maxHeight: `${scrollMaxHeight}px` }}
              className="overflow-y-auto flex-1 min-h-0 p-1.5 space-y-0.5"
            >
              {selectableListOptions.map((item, idx) => {
                const active = activeOptionKey === item.key;
                const highlighted = highlightedIndex === idx;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="option"
                    data-source-opt-index={idx}
                    aria-selected={active}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectItem(item)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs sm:text-sm text-right transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 font-semibold'
                        : highlighted
                          ? 'bg-slate-100 text-slate-900'
                          : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {active && <Check size={14} className="text-emerald-600 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {/* تذييل ثابت (sticky footer) خارج منطقة التمرير: خيار «أخرى (إضافة مرجع مخصص)» */}
            <div className="shrink-0 bg-white border-t border-slate-200 p-1.5">
              <button
                type="button"
                role="option"
                data-source-opt-index={customNewIndex}
                aria-selected={activeOptionKey === CUSTOM_NEW_KEY}
                onMouseEnter={() => setHighlightedIndex(customNewIndex)}
                onClick={() => handleSelectItem(flatOptions[customNewIndex])}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs sm:text-sm text-right font-medium transition-colors ${
                  highlightedIndex === customNewIndex
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Plus size={14} className="text-emerald-600 shrink-0" />
                  <span className="truncate">أخرى (إضافة مرجع مخصص)</span>
                </span>
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="flex flex-col gap-1.5" dir="rtl">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={baseId} className="text-sm font-semibold text-slate-700">
          {label}
        </label>
        {isCustomInput && (
          <span className="text-[11px] font-medium text-slate-400 tabular-nums">
            {formatNumber(customLabel.length)} / {formatNumber(CUSTOM_SOURCE_MAX_LENGTH)}
          </span>
        )}
      </div>

      {isCustomInput ? (
        /* التحويل المباشر في نفس المكان (نفس العرض والارتفاع تماماً دون أي حقل إضافي) */
        <div className="relative">
          <input
            ref={customInputRef}
            id={baseId}
            type="text"
            disabled={disabled}
            required={required}
            maxLength={CUSTOM_SOURCE_MAX_LENGTH}
            placeholder="اكتب اسم المرجع المخصص"
            value={customLabel}
            onKeyDown={handleCustomInputKeyDown}
            onChange={(e) => {
              onChange({
                source: 'custom',
                customLabel: e.target.value.slice(0, CUSTOM_SOURCE_MAX_LENGTH),
                isCustomInput: true,
              });
            }}
            aria-invalid={Boolean(error) || undefined}
            className={`w-full h-[42px] pr-3.5 pl-9 border rounded-lg text-sm text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 transition-colors ${
              error ? 'border-red-400' : 'border-emerald-500'
            }`}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={handleReturnToList}
            title="العودة إلى القائمة"
            aria-label="العودة إلى القائمة"
            className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <Undo2 size={14} />
          </button>
        </div>
      ) : (
        <button
          ref={triggerRef}
          id={baseId}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          onKeyDown={handleTriggerKeyDown}
          onClick={() => setIsOpen((prev) => !prev)}
          className={`w-full h-[42px] flex items-center justify-between gap-2 px-3.5 border rounded-lg text-sm bg-white text-right transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-600 ${
            error
              ? 'border-red-400 text-slate-900'
              : isOpen
                ? 'border-emerald-600 ring-2 ring-emerald-500/20 text-slate-900'
                : 'border-slate-200 text-slate-900 hover:border-slate-300'
          }`}
        >
          <span className={`truncate ${selectedDisplayLabel ? 'text-slate-900' : 'text-slate-400'}`}>
            {selectedDisplayLabel || 'اختر مرجع الهدف...'}
          </span>
          <ChevronDown
            size={16}
            className={`shrink-0 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-emerald-600' : ''
            }`}
          />
        </button>
      )}

      {/* اقتراح اختيار مرجع موجود عند التطابق (غير حساس لحالة الأحرف) منعاً للتكرار */}
      {isCustomInput && duplicateSuggestion && (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
          <span className="truncate">
            موجود مسبقاً: <strong>{duplicateSuggestion.label}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              prevSelectionRef.current = {
                source: duplicateSuggestion.source,
                customLabel: duplicateSuggestion.customLabel,
              };
              onChange({
                source: duplicateSuggestion.source,
                customLabel: duplicateSuggestion.customLabel,
                isCustomInput: false,
              });
              window.setTimeout(() => triggerRef.current?.focus(), 15);
            }}
            className="shrink-0 font-bold text-emerald-700 hover:underline"
          >
            اختياره
          </button>
        </div>
      )}

      {error && <span className="text-xs text-red-600 font-medium">{error}</span>}

      {portalMenu}
    </div>
  );
};

export default SourceSelect;
