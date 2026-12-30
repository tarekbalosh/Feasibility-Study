import React from "react"
import clsx from "clsx"
import { twMerge } from "tailwind-merge"

export type ButtonVariant = "primary" | "secondary" | "dark" | "ghost" | "outline" | "danger"

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  className?: string
  children: React.ReactNode
}

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  className = "",
  children,
  ...props
}) => {
  const baseClasses =
    // Enterplan §6.1 — 14px / 600, 8px radius, 10px 18px padding, 3px brand focus ring
    "inline-flex items-center justify-center gap-2 px-[18px] py-2.5 min-h-[44px] sm:min-h-0 text-sm font-semibold rounded-lg transition-colors duration-150 focus:outline-none focus-visible:shadow-focus disabled:opacity-50 disabled:cursor-not-allowed"

  const variantClasses = {
    primary: "bg-brand-blue hover:bg-brand-blue-hover text-white shadow-sm",
    secondary:
      "bg-surface hover:bg-surface-subtle text-ink border border-line hover:border-line-strong",
    dark: "bg-brand-navy hover:bg-brand-navy-hover text-white",
    ghost: "bg-transparent hover:bg-surface-subtle text-ink-secondary hover:text-ink",
    outline:
      "bg-transparent border border-line hover:border-line-strong hover:bg-surface-subtle text-ink",
    danger: "bg-danger hover:bg-red-600 text-white shadow-sm",
  }

  return (
    <button
      className={twMerge(clsx(baseClasses, variantClasses[variant], className))}
      {...props}
    >
      {children}
    </button>
  )
}

export default Button
