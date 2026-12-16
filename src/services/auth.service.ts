import axios from "axios"
import { API_BASE_URL } from "../lib/apiBaseUrl"

// نفس العنوان الذي يستعمله lib/axios — لا اشتقاق موازٍ.
const baseURL = API_BASE_URL

/** Logout – clear client tokens and call backend if needed */
export const logout = async (): Promise<void> => {
  try {
    // We use plain axios here to avoid interceptor infinite loops
    await axios.post(`${baseURL}/auth/logout`)
  } catch {
    // Ignore error if logout fails
  }
  localStorage.removeItem("accessToken")
  localStorage.removeItem("refreshToken")
  localStorage.removeItem("user")
}

/** Refresh access token – returns new token string */
export const refreshToken = async (): Promise<string> => {
  const currentRefreshToken = localStorage.getItem("refreshToken")
  if (!currentRefreshToken) {
    throw new Error("No refresh token available")
  }

  // Use plain axios to avoid interceptor infinite loops
  const res = await axios.post<{ success: boolean; token: string; refreshToken: string }>(
    `${baseURL}/auth/refresh-token`,
    { refreshToken: currentRefreshToken }
  )

  const newToken = res.data.token
  const newRefreshToken = res.data.refreshToken

  if (newToken) {
    localStorage.setItem("accessToken", newToken)
  }
  if (newRefreshToken) {
    localStorage.setItem("refreshToken", newRefreshToken)
  }
  return newToken
}
