import React from "react"
import { AuthCard, type AuthMode } from "@/components/auth/AuthCard"

interface PasswordlessFormProps {
  mode?: AuthMode
  redirectTo?: string
}

/**
 * غلاف توافقي يوجّه إلى المكوّن الموحّد AuthCard.
 */
export const PasswordlessForm: React.FC<PasswordlessFormProps> = ({
  mode = "login",
  redirectTo,
}) => {
  return <AuthCard initialMode={mode} redirectTo={redirectTo} />
}

export default PasswordlessForm
