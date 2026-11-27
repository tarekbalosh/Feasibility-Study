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
            className="text-sm font-semibold text-slate-700"
          >
            {label}
          </label>
        )}
        <div className="relative rounded-lg shadow-sm">
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? errorId : undefined}
            className={clsx(
              "w-full px-4 py-2.5 border rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all duration-150",
              error
                ? "border-red-400 focus:border-red-500 focus:ring-red-500/25"
                : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/25",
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
