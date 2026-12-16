import React from "react"
import clsx from "clsx"

type BadgeVariant = "default" | "brand" | "success" | "warning" | "danger"

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  className?: string
  children: React.ReactNode
}

export const Badge: React.FC<BadgeProps> = ({
  variant = "default",
  className = "",
  children,
  ...props
}) => {
  const baseClasses =
    "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-semibold"

  const variantClasses = {
    default: "bg-surface-subtle text-ink-secondary border-line",
    brand: "bg-brand-blue-light text-brand-blue border-brand-blue-border",
    success: "bg-success-light text-emerald-700 border-emerald-200",
    warning: "bg-warning-light text-amber-700 border-amber-200",
    danger: "bg-danger-light text-red-700 border-red-200",
  }

  return (
    <span
      className={clsx(baseClasses, variantClasses[variant], className)}
      {...props}
    >
      {children}
    </span>
  )
}

export default Badge
