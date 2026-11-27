'use client';
import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import { toast } from 'react-hot-toast'; // adjust if using a different toast library
import { mapError } from '../utils/errorMessages';
import * as authService from '../services/auth.service';
import { API_BASE_URL } from './apiBaseUrl';

// API URL – يُشتق في lib/apiBaseUrl حتى لا ينحرف عن بقية المستهلكين
const baseURL = API_BASE_URL;

/**
 * طلب صامت: لا يعرض الاعتراضُ تنبيهاً عند فشله.
 * يُستخدم لأمرين:
 *  • الفحوص الخلفية (حالة مساحة العمل) — يجري بعضها على صفحات
 *    عامة، فلا يجوز أن يرى الزائر تنبيه «خطأ في الخادم» وهو يتصفّح.
 *  • الطلبات التي يعالج مُستدعيها الخطأ بنفسه — وإلا ظهر تنبيهان.
 */
declare module 'axios' {
  export interface AxiosRequestConfig {
    /** يتخطى التنبيه العام والتحويل القسري معاً (متوافق مع الاستخدام القديم) */
    silent?: boolean
    /** يتخطى التنبيه العام فقط (لمنع تكرار التنبيهات إذا كان المُستدعي يعالج الخطأ) */
    skipToast?: boolean
    /** يتخطى التحويل القسري لتسجيل الدخول عند خطأ 401 (للفحوص الخلفية) */
    skipAuthRedirect?: boolean
  }
}

// Create Axios instance – withCredentials enables sending httpOnly refresh‑token cookie
const api: AxiosInstance = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 60000, // Increased to 60s to allow Render free tier backend to wake up
});

// ---------- Request interceptor ----------
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('accessToken');
      if (token) {
        config.headers = config.headers ?? {};
        config.headers.Authorization = `Bearer ${token}`;
      }
      const activeWorkspaceId = localStorage.getItem('active_workspace_id');
      if (activeWorkspaceId) {
        config.headers = config.headers ?? {};
        config.headers['x-workspace-id'] = activeWorkspaceId;
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// ---------- Helper for retry (network errors only) ----------
// Only retry when there is NO response at all (connection refused, timeout)
// Never retry on 4xx / 5xx / 429 — those are server decisions
const isNetworkError = (error: any) => 
  !error.response && 
  Boolean(error.isAxiosError) && 
  error.code !== 'ERR_CANCELED' && 
  !axios.isCancel(error);

// ---------- Response interceptor ----------
api.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config;
    const url = originalRequest?.url || '';
    const isAuthEndpoint = url.includes('/auth/');

    // 1️⃣ Retry on transient network errors or 503 DATABASE_UNAVAILABLE (Neon cold start) — NEVER for auth endpoints
    if (!isAuthEndpoint) {
      const retryCount = (originalRequest as any)?._retryCount || 0;
      const isTransientDbError =
        error.response?.status === 503 &&
        (error.response?.data as any)?.error?.code === 'DATABASE_UNAVAILABLE';
      if ((isNetworkError(error) || isTransientDbError) && originalRequest && retryCount < 2) {
        (originalRequest as any)._retryCount = retryCount + 1;
        await new Promise((res) => setTimeout(res, 600 * Math.pow(2, retryCount)));
        return api.request(originalRequest);
      }
    }

    // 2️⃣ Handle 401 – try to refresh token once (skip for login/register/refresh endpoints)
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !isAuthEndpoint &&
      !(originalRequest as any)._retry
    ) {
      (originalRequest as any)._retry = true;
      try {
        const newAccess = await authService.refreshToken(); // should return new JWT string
        if (newAccess) {
          localStorage.setItem('accessToken', newAccess);
          originalRequest.headers = originalRequest.headers ?? {};
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api.request(originalRequest);
        }
      } catch (refreshErr) {
        // Refresh failed → the session is dead; clear it either way.
        await authService.logout();

        // ...لكن التحويل القسري للطلبات التي بدأها المستخدم وحدها:
        // فحصٌ خلفي (حالة مساحة العمل) يجري على الصفحة الرئيسية أيضاً،
        // ورمزٌ منتهٍ في المتصفح كان يقتلع الزائر من الصفحة التي يقرؤها
        // ويرميه في شاشة تسجيل الدخول بلا سبب ظاهر له.
        const skipRedirect = Boolean(
          (originalRequest as any)?.silent || (originalRequest as any)?.skipAuthRedirect
        );
        if (typeof window !== 'undefined' && !skipRedirect) {
          window.location.href = '/auth/register';
        }
        return Promise.reject(refreshErr);
      }
    }

    // 3️⃣ Handle 403 WORKSPACE_REQUIRED – the account has no workspace yet.
    //    الحارس على الخادم يرفع هذا الرمز على كل مسارات الأدوات، فالتقاطه
    //    هنا يغطّي أي صفحة تنادي الـ API حتى لو لم تُلَفّ بحارس الواجهة.
    const errorCode = (error.response?.data as any)?.error?.code
    const skipRedirect = Boolean(
      (originalRequest as any)?.silent || (originalRequest as any)?.skipAuthRedirect
    );
    
    if (
      error.response?.status === 403 &&
      errorCode === 'WORKSPACE_REQUIRED' &&
      !skipRedirect
    ) {
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth/register')) {
        toast.error('يرجى إدخال بريدك الإلكتروني للبدء.', {
          id: 'workspace-required',
        })
        const returnTo = encodeURIComponent(
          window.location.pathname + window.location.search
        )
        window.location.href = `/auth/register?returnTo=${returnTo}`
      }
      return Promise.reject(error)
    }

    // 4️⃣ Unified error handling – map to Arabic message, show toast
    //    Skip toast for auth endpoints (they handle their own error UI)
    //    and for requests explicitly marked silent.
    const skipToast = Boolean(
      (originalRequest as any)?.silent || (originalRequest as any)?.skipToast
    );
    if (!isAuthEndpoint && !skipToast) {
      const friendly = mapError(error);
      toast.error(friendly);
    }
    return Promise.reject(error);
  }
);

export default api;
