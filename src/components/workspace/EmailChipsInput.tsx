import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import clsx from "clsx"
import { Check, ChevronDown, X } from "lucide-react"
import {
  INVITE_ROLE_OPTIONS,
  type InvitableRole,
  type WorkspaceInviteDraft,
} from "@/types/workspace"

/** حد أقصى للدعوات — يطابق حدّ الخادم */
export const MAX_INVITES = 25

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** المحارف التي تُنهي إدخال بريد وتحوّله إلى شريحة */
const SEPARATORS = [",", ";", " ", "\n", "\t"]

interface EmailChipsInputProps {
  invites: WorkspaceInviteDraft[]
  onChange: (invites: WorkspaceInviteDraft[]) => void
  /** الدور الافتراضي لكل بريد يُضاف */
  defaultRole?: InvitableRole
  disabled?: boolean
}

// ——————————————————————————————————————————————
// قائمة الأدوار المنسدلة — مكوّن فرعي
// ——————————————————————————————————————————————

interface RoleDropdownProps {
  currentRole: InvitableRole
  disabled?: boolean
  onChange: (role: InvitableRole) => void
}

const RoleDropdown: React.FC<RoleDropdownProps> = ({
  currentRole,
  disabled,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1)
  const [menuPosition, setMenuPosition] = useState<{
    top: number
    left: number
    placement: "bottom" | "top"
  }>({ top: 0, left: 0, placement: "bottom" })

  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listboxId = useId()

  useEffect(() => {
    setMounted(true)
  }, [])

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false)
    setHighlightedIndex(-1)
    if (returnFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus()
      })
    }
  }, [])

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === "undefined") return
    const triggerRect = triggerRef.current.getBoundingClientRect()
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const menuWidth = menuRef.current?.offsetWidth || 144
    const menuHeight =
      menuRef.current?.offsetHeight || INVITE_ROLE_OPTIONS.length * 42 + 4
    const gap = 6
    const viewportPadding = 8

    const isRtl =
      triggerRef.current.closest("[dir]")?.getAttribute("dir") === "rtl" ||
      document.documentElement.dir === "rtl" ||
      getComputedStyle(triggerRef.current).direction === "rtl"

    let left = isRtl ? triggerRect.right - menuWidth : triggerRect.left
    left = Math.max(
      viewportPadding,
      Math.min(left, viewportWidth - menuWidth - viewportPadding)
    )

    const spaceBelow = viewportHeight - triggerRect.bottom - viewportPadding
    const spaceAbove = triggerRect.top - viewportPadding
    const shouldFlipUp = spaceBelow < menuHeight + gap && spaceAbove > spaceBelow

    let top = shouldFlipUp
      ? triggerRect.top - menuHeight - gap
      : triggerRect.bottom + gap
    top = Math.max(
      viewportPadding,
      Math.min(top, viewportHeight - menuHeight - viewportPadding)
    )

    setMenuPosition({
      top,
      left,
      placement: shouldFlipUp ? "top" : "bottom",
    })
  }, [])

  const useIsomorphicLayoutEffect =
    typeof window !== "undefined" ? useLayoutEffect : useEffect

  useIsomorphicLayoutEffect(() => {
    if (!isOpen) return
    updatePosition()
    const rafId = requestAnimationFrame(() => updatePosition())
    return () => cancelAnimationFrame(rafId)
  }, [isOpen, updatePosition])

  // إغلاق عند النقر خارج القائمة أو التمرير/تغيير الحجم ودعم لوحة المفاتيح
  useEffect(() => {
    if (!isOpen) return

    const currentIdx = INVITE_ROLE_OPTIONS.findIndex(
      (opt) => opt.value === currentRole
    )
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0)

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        closeMenu(false)
      }
    }

    const handleScrollOrResize = (e: Event) => {
      if (
        e.type === "scroll" &&
        menuRef.current &&
        e.target instanceof Node &&
        menuRef.current.contains(e.target)
      ) {
        return
      }
      closeMenu(false)
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        closeMenu(true)
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        setHighlightedIndex((prev) =>
          prev < INVITE_ROLE_OPTIONS.length - 1 ? prev + 1 : 0
        )
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : INVITE_ROLE_OPTIONS.length - 1
        )
      } else if (e.key === "Home") {
        e.preventDefault()
        setHighlightedIndex(0)
      } else if (e.key === "End") {
        e.preventDefault()
        setHighlightedIndex(INVITE_ROLE_OPTIONS.length - 1)
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        setHighlightedIndex((currentIdx) => {
          const targetOpt = INVITE_ROLE_OPTIONS[currentIdx]
          if (targetOpt) {
            onChange(targetOpt.value)
            closeMenu(true)
          }
          return currentIdx
        })
      } else if (e.key === "Tab") {
        closeMenu(false)
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    window.addEventListener("scroll", handleScrollOrResize, true)
    window.addEventListener("resize", handleScrollOrResize)
    document.addEventListener("keydown", handleKeyDown)

    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      window.removeEventListener("scroll", handleScrollOrResize, true)
      window.removeEventListener("resize", handleScrollOrResize)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isOpen, currentRole, onChange, closeMenu])

  const currentOption = INVITE_ROLE_OPTIONS.find(
    (opt) => opt.value === currentRole
  )

  const toggleMenu = () => {
    if (disabled) return
    if (!isOpen) {
      updatePosition()
      setIsOpen(true)
    } else {
      closeMenu(false)
    }
  }

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault()
      updatePosition()
      setIsOpen(true)
    }
  }

  return (
    <div className="relative shrink-0">
      {/* زر فتح القائمة */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={toggleMenu}
        onKeyDown={handleTriggerKeyDown}
        className={clsx(
          "flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-150",
          isOpen
            ? "border-indigo-400 bg-indigo-50 text-indigo-700 shadow-sm ring-1 ring-indigo-200"
            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
          disabled && "opacity-50 cursor-not-allowed"
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
      >
        {currentOption?.label ?? "عضو"}
        <ChevronDown
          className={clsx(
            "h-3.5 w-3.5 text-slate-400 transition-transform duration-200",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {/* القائمة المنسدلة */}
      {isOpen &&
        mounted &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            style={{
              top: `${menuPosition.top}px`,
              left: `${menuPosition.left}px`,
            }}
            data-placement={menuPosition.placement}
            className="fixed z-dropdown w-36 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg animate-in fade-in slide-in-from-top-1 duration-150"
            role="listbox"
            dir="rtl"
          >
            {INVITE_ROLE_OPTIONS.map((option, idx) => {
              const isSelected = option.value === currentRole
              const isHighlighted = idx === highlightedIndex

              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={disabled}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => {
                    onChange(option.value)
                    closeMenu(true)
                  }}
                  className={clsx(
                    "flex w-full items-center justify-between px-3 py-2.5 text-right text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
                    isSelected
                      ? "bg-indigo-50/60 font-bold text-indigo-700"
                      : isHighlighted
                      ? "bg-slate-100 font-medium text-slate-900"
                      : "font-medium text-slate-700 hover:bg-slate-50"
                  )}
                >
                  <span>{option.label}</span>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-indigo-600" strokeWidth={2.5} />
                  )}
                </button>
              )
            })}
          </div>,
          document.body
        )}
    </div>
  )
}

// ——————————————————————————————————————————————
// حقل إدخال إيميلات متعدد (Tag/Chip) — المكوّن الرئيسي
// ——————————————————————————————————————————————

/**
 * حقل إدخال إيميلات متعدد (Tag/Chip) مع اختيار دور لكل عضو.
 *
 * يقبل الإدخال بالفاصلة أو المسافة أو Enter، ويقبل لصق قائمة كاملة
 * دفعةً واحدة (مفصولة بفواصل أو أسطر) — وهي الحالة الشائعة حين
 * يُنسخ الفريق من جدول أو من رسالة.
 */
export const EmailChipsInput: React.FC<EmailChipsInputProps> = ({
  invites,
  onChange,
  defaultRole = "member",
  disabled = false,
}) => {
  const [draft, setDraft] = useState("")
  const [draftName, setDraftName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  /**
   * يحوّل نصاً (بريداً واحداً أو قائمة ملصوقة) إلى شرائح.
   * يعيد الجزء المتبقّي الذي لم يُغلق بفاصل بعد، ليبقى في الحقل.
   */
  const commit = useCallback(
    (raw: string, currentName: string = ""): string => {
      const candidates = raw
        .split(/[,;\s\n\t]+/)
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean)

      if (candidates.length === 0) return ""

      const existing = new Set(invites.map((invite) => invite.email))
      const added: WorkspaceInviteDraft[] = []
      const invalid: string[] = []
      let duplicate = false

      for (let i = 0; i < candidates.length; i++) {
        const email = candidates[i]
        
        if (!EMAIL_PATTERN.test(email)) {
          invalid.push(email)
          continue
        }
        if (existing.has(email)) {
          duplicate = true
          continue
        }
        if (invites.length + added.length >= MAX_INVITES) break

        existing.add(email)
        const name = (i === 0 && currentName.trim()) ? currentName.trim() : undefined
        added.push({ email, name, role: defaultRole })
      }

      if (invalid.length > 0) {
        setError(`بريد غير صالح: ${invalid.join("، ")}`)
      } else if (invites.length + added.length >= MAX_INVITES) {
        setError(`الحد الأقصى ${MAX_INVITES} دعوة في المرّة الواحدة.`)
      } else if (duplicate) {
        setError("هذا البريد مضاف بالفعل.")
      } else {
        setError(null)
      }

      if (added.length > 0) onChange([...invites, ...added])

      // ما لم يُقبل يبقى في الحقل ليصحّحه المستخدم بدل أن يختفي
      return invalid.join(", ")
    },
    [invites, onChange, defaultRole]
  )

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault()
      const remaining = commit(draft, draftName)
      setDraft(remaining)
      if (!remaining) setDraftName("")
      return
    }

    if (SEPARATORS.includes(event.key)) {
      // المسافة داخل حقل فارغ ليست فاصلاً
      if (!draft.trim()) {
        if (event.key !== " ") event.preventDefault()
        return
      }
      event.preventDefault()
      const remaining = commit(draft, draftName)
      setDraft(remaining)
      if (!remaining) setDraftName("")
      return
    }

    // Backspace على حقل فارغ يحذف آخر شريحة — سلوك متوقّع في هذا النمط
    if (event.key === "Backspace" && !draft && invites.length > 0) {
      onChange(invites.slice(0, -1))
      setError(null)
    }
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData("text")
    if (!text) return
    event.preventDefault()
    const remaining = commit(`${draft}${text}`, draftName)
    setDraft(remaining)
    if (!remaining) setDraftName("")
  }

  /** الخروج من الحقل يُثبّت ما كُتب — فلا يُفقد بريد لأن المستخدم نسي Enter */
  const handleBlur = () => {
    if (draft.trim()) {
      const remaining = commit(draft, draftName)
      setDraft(remaining)
      if (!remaining) setDraftName("")
    }
  }

  const removeInvite = (email: string) => {
    onChange(invites.filter((invite) => invite.email !== email))
    setError(null)
  }

  const changeRole = (email: string, role: InvitableRole) => {
    onChange(
      invites.map((invite) =>
        invite.email === email ? { ...invite, role } : invite
      )
    )
  }

  const changeName = (email: string, name: string) => {
    onChange(
      invites.map((invite) =>
        invite.email === email ? { ...invite, name } : invite
      )
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="text-sm font-semibold text-slate-700">
        دعوة الأعضاء بالبريد الإلكتروني
      </label>

      {/* صندوق الإدخال — النقر في أي مكان منه يركّز الحقل */}
      <div
        className={clsx(
          "flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-xl border bg-white px-2 py-2 shadow-sm transition-all duration-150",
          error
            ? "border-red-300 focus-within:border-red-500 focus-within:ring-1 focus-within:ring-red-500"
            : "border-slate-200 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500",
          disabled && "opacity-60 pointer-events-none"
        )}
      >
        <input
          type="text"
          placeholder="اسم العضو (مطلوب)"
          disabled={disabled}
          value={draftName}
          onChange={(event) => setDraftName(event.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full sm:w-1/3 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none px-2 py-1"
        />
        
        <div className="hidden sm:block w-px self-stretch bg-slate-200 my-1"></div>

        <div className="flex-1 flex" onClick={() => inputRef.current?.focus()}>
          <input
            ref={inputRef}
            type="email"
            dir="ltr"
            inputMode="email"
            autoComplete="off"
            disabled={disabled}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value)
              if (error) setError(null)
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            onBlur={handleBlur}
            placeholder="name@company.com — الفاصلة أو Enter للإضافة"
            className="w-full bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none text-left px-2 py-1"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            const remaining = commit(draft, draftName)
            setDraft(remaining)
            if (!remaining) setDraftName("")
          }}
          disabled={!draft.trim() && !draftName.trim()}
          className="shrink-0 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          إضافة
        </button>
      </div>

      {error ? (
        <span className="text-xs font-medium text-red-500">{error}</span>
      ) : (
        <span className="text-xs text-slate-500">
          يمكنك لصق عدة عناوين دفعة واحدة. أضيف {invites.length} من أصل{" "}
          {MAX_INVITES}.
        </span>
      )}

      {/* الشرائح — لكل عضو دوره الخاص مع قائمة منسدلة مخصصة */}
      {invites.length > 0 && (
        <ul className="flex flex-col gap-2">
          {invites.map((invite) => (
            <li
              key={invite.email}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
            >
              <input
                type="text"
                placeholder="اسم العضو (مطلوب)"
                value={invite.name || ""}
                onChange={(e) => changeName(invite.email, e.target.value)}
                disabled={disabled}
                required
                className={clsx(
                  "w-32 sm:w-48 rounded-md border px-2 py-1.5 text-sm font-bold shadow-sm focus:outline-none focus:ring-1 transition-colors",
                  !invite.name?.trim() 
                    ? "border-red-300 bg-red-50 text-red-900 placeholder-red-400 focus:border-red-500 focus:ring-red-500" 
                    : "border-slate-200 bg-white text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:ring-indigo-500"
                )}
              />
              
              <span
                dir="ltr"
                className="flex-1 min-w-0 truncate text-sm text-slate-500 text-left border-r border-slate-200 pr-3 mr-1"
                title={invite.email}
                data-clarity-mask="true"
              >
                {invite.email}
              </span>

              <RoleDropdown
                currentRole={invite.role}
                disabled={disabled}
                onChange={(role) => changeRole(invite.email, role)}
              />

              <button
                type="button"
                disabled={disabled}
                onClick={() => removeInvite(invite.email)}
                aria-label={`إزالة ${invite.email}`}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default EmailChipsInput

