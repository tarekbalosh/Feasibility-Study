import React from "react"
import clsx from "clsx"

/**
 * Enterplan logo — vectorised from public/logo-enterplan.jpeg
 * Architectural doorway (#1C2434) + electric-blue focal dot (#1A4BE6).
 *
 * Usage rules (brand identity §5):
 *  - variant="mark"  → icon only (favicons, collapsed sidebars, small spaces)
 *  - variant="full"  → icon + "Enterplan" wordmark
 *  - tone="dark"     → on #F8F9FA / #FFFFFF surfaces (default)
 *  - tone="light"    → on #1C2434 dark surfaces: frame + wordmark invert to white,
 *                      focal dot stays electric blue (#3B6BFF for contrast)
 */

export const BRAND_NAME = "Enterplan"

type LogoTone = "dark" | "light"

interface EnterplanMarkProps extends React.SVGProps<SVGSVGElement> {
  size?: number
  tone?: LogoTone
  title?: string
}

export const EnterplanMark: React.FC<EnterplanMarkProps> = ({
  size = 28,
  tone = "dark",
  title = BRAND_NAME,
  className,
  ...props
}) => {
  const frame = tone === "light" ? "#FFFFFF" : "#1C2434"
  const dot = tone === "light" ? "#3B6BFF" : "#1A4BE6"

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={clsx("shrink-0", className)}
      {...props}
    >
      <title>{title}</title>
      <path
        d="M1.4 62.6V1.4H62.6V62.6H46.9V17.2H17.1V62.6Z"
        stroke={frame}
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
      <circle cx={38.3} cy={39.9} r={4.3} fill={dot} />
    </svg>
  )
}

interface EnterplanLogoProps {
  variant?: "full" | "mark"
  tone?: LogoTone
  /** Mark height in px; the wordmark scales with it. */
  size?: number
  className?: string
  wordmarkClassName?: string
}

export const EnterplanLogo: React.FC<EnterplanLogoProps> = ({
  variant = "full",
  tone = "dark",
  size = 28,
  className,
  wordmarkClassName,
}) => {
  if (variant === "mark") {
    return <EnterplanMark size={size} tone={tone} className={className} />
  }

  return (
    <span
      dir="ltr"
      className={clsx("inline-flex items-center", className)}
      style={{ gap: Math.round(size * 0.4) }}
    >
      <EnterplanMark size={size} tone={tone} aria-hidden="true" />
      <span
        className={clsx(
          "font-bold leading-none tracking-[-0.02em]",
          tone === "light" ? "text-white" : "text-brand-navy",
          wordmarkClassName
        )}
        style={{ fontSize: Math.round(size * 0.72) }}
      >
        {BRAND_NAME}
      </span>
    </span>
  )
}

export default EnterplanLogo
