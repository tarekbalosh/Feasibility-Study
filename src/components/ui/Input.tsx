import React, { useId } from "react"
import clsx from "clsx"
import { AlertCircle } from "lucide-react"

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  className?: string
  containerClassName?: string
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    { label, error, className = "", containerClassName = "", id, ...props },
    ref
  ) => {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const errorId = `${inputId}-error`

    return (
      <div className={clsx("flex flex-col gap-1.5 w-full", containerClassName)}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-semibold text-ink"
          >
            {label}
          </label>
        )}
        <div className="relative">
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
            className={clsx(
              "w-full h-11 sm:h-10 px-3.5 bg-surface border rounded-lg text-base sm:text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-[3px] transition-colors duration-150 disabled:bg-surface-subtle disabled:cursor-not-allowed",
              error
                ? "border-danger focus:border-danger focus:ring-danger-light"
                : "border-line hover:border-line-strong focus:border-brand-blue focus:ring-brand-blue-light",
              className
            )}
            {...props}
          />
        </div>
        {error && (
          <span
            id={errorId}
            role="alert"
            className="flex items-center gap-1.5 text-xs text-red-600 font-medium mt-0.5"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
            <span>{error}</span>
          </span>
        )}
      </div>
    )
  }
)

Input.displayName = "Input"

export default Input
