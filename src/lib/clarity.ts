/**
 * Microsoft Clarity — دوال مساعدة آمنة للاستخدام من الواجهة.
 * كل دالة تتحقق من وجود window و window.clarity قبل الاستدعاء،
 * فلا تحدث أخطاء أثناء الـ SSR أو في بيئة التطوير (حيث لا يُحمَّل السكربت).
 */

type ClarityCommand =
  | "identify"
  | "set"
  | "event"
  | "upgrade"
  | "consent"
  | "metadata"

export interface ClarityFunction {
  // identify: (customId, customSessionId?, customPageId?, friendlyName?)
  (
    command: "identify",
    customId: string,
    customSessionId?: string,
    customPageId?: string,
    friendlyName?: string
  ): void
  (command: "set", key: string, value: string | string[]): void
  (command: "event", eventName: string): void
  (command: "upgrade", reason: string): void
  (command: "consent", granted?: boolean): void
  (command: ClarityCommand, ...args: unknown[]): void
  q?: unknown[][]
}

declare global {
  interface Window {
    clarity?: ClarityFunction
  }
}

/** اسم الحدث الذي يُطلقه مكوّن MicrosoftClarity بعد تهيئة window.clarity */
export const CLARITY_READY_EVENT = "clarity:ready"

function getClarity(): ClarityFunction | null {
  if (typeof window === "undefined") return null
  return typeof window.clarity === "function" ? window.clarity : null
}

export function isClarityAvailable(): boolean {
  return getClarity() !== null
}

/** يربط جلسة Clarity الحالية بحساب العميل (بعد تسجيل الدخول أو استرجاع الجلسة). */
export function identifyClarityUser(userId: string, friendlyName?: string): void {
  const clarity = getClarity()
  if (!clarity || !userId) return
  try {
    clarity("identify", userId, undefined, undefined, friendlyName)
  } catch {
    /* تجاهل أي خطأ من سكربت طرف ثالث */
  }
}

/** يضيف وسماً مخصصاً لتصفية الجلسات في لوحة Clarity. */
export function setClarityTag(key: string, value: string): void {
  const clarity = getClarity()
  if (!clarity || !key) return
  try {
    clarity("set", key, value)
  } catch {
    /* تجاهل */
  }
}

/** يسجّل حدثاً مخصصاً (Smart Event) في Clarity. */
export function trackClarityEvent(eventName: string): void {
  const clarity = getClarity()
  if (!clarity || !eventName) return
  try {
    clarity("event", eventName)
  } catch {
    /* تجاهل */
  }
}

/**
 * ينفّذ callback فور جاهزية Clarity (أو مباشرة إن كان جاهزاً).
 * يعيد دالة لإلغاء الاشتراك — مناسبة للاستخدام داخل useEffect.
 */
export function onClarityReady(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {}
  if (isClarityAvailable()) {
    callback()
  }
  window.addEventListener(CLARITY_READY_EVENT, callback)
  return () => window.removeEventListener(CLARITY_READY_EVENT, callback)
}
