export interface PlanReturnState {
  path: string
  rowKey?: string
  scrollY?: number
  savedAt: number
}

const STORAGE_KEY = "enterplan_plan_return_state"
const MAX_AGE_MS = 30 * 60 * 1000 // 30 دقيقة

/**
 * السماح فقط بروابط العودة الداخلية تحت /dashboard/ لمنع Open Redirect
 */
export function sanitizeReturnTo(raw?: string | string[] | null): string | null {
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith("/dashboard/")) return null
  if (trimmed.startsWith("//")) return null
  return trimmed
}

/**
 * تحديد نص زر الرجوع المناسب حسب مصدر الفتح
 */
export function getReturnLabel(returnTo: string | null): string {
  if (!returnTo) return "العودة إلى لوحة القيادة"
  if (returnTo.startsWith("/dashboard/Goals")) return "الرجوع إلى الأهداف"
  return "الرجوع إلى الخطة"
}

/**
 * إرفاق معامل returnTo برابط الأداة
 */
export function appendReturnTo(href: string, returnTo?: string | null): string {
  if (!returnTo) return href
  const separator = href.includes("?") ? "&" : "?"
  return `${href}${separator}returnTo=${encodeURIComponent(returnTo)}`
}

/**
 * حفظ موضع الصف والتمرير قبل مغادرة جدول الخطة نحو أداة مرجعية
 */
export function savePlanReturnState(params: {
  path: string
  rowKey?: string | null
  scrollY?: number
}): void {
  if (typeof window === "undefined") return
  try {
    const state: PlanReturnState = {
      path: params.path,
      rowKey: params.rowKey || undefined,
      scrollY: typeof params.scrollY === "number" ? params.scrollY : window.scrollY,
      savedAt: Date.now(),
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // تجاهل أخطاء التخزين
  }
}

/**
 * استرجاع موضع الصف المحفوظ إذا طابق المسار الحالي (مع الفلاتر) ثم حذفه
 */
export function consumePlanReturnState(currentPath: string): PlanReturnState | null {
  if (typeof window === "undefined") return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlanReturnState
    if (!parsed || Date.now() - parsed.savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(STORAGE_KEY)
      return null
    }
    if (parsed.path !== currentPath) return null
    sessionStorage.removeItem(STORAGE_KEY)
    return parsed
  } catch {
    return null
  }
}
