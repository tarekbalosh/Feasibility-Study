import { useCallback, useState } from 'react';
import { useRouter } from 'next/router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import api from '@/lib/axios';
import { useAuth } from '@/context/AuthContext';
import type { PlatformPermission, PlatformRole } from '@/config/platformPermissions';

export interface PlatformAccess {
  isPlatformAdmin: boolean;
  role: PlatformRole | null;
  permissions: PlatformPermission[];
}

/**
 * هل المستخدم الحالي مسؤول للمنصة؟ — يُحسم على الخادم من قاعدة البيانات.
 * يُستخدم لإظهار زر «الانتقال إلى لوحة تحكم المنصة» حصراً للحسابات المصرّح لها.
 */
export function usePlatformAdmin() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isEntering, setIsEntering] = useState(false);
  const userId = user?.id ?? null;

  const { data, isLoading } = useQuery<PlatformAccess>({
    queryKey: ['platform-admin-access', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      try {
        const res = await api.get('/platform-admin/me', { silent: true, skipAuthRedirect: true });
        const d = res.data?.data;
        return {
          isPlatformAdmin: Boolean(d?.isPlatformAdmin),
          role: d?.role ?? null,
          permissions: Array.isArray(d?.permissions) ? d.permissions : [],
        };
      } catch {
        return { isPlatformAdmin: false, role: null, permissions: [] };
      }
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  /**
   * يُنشئ جلسة لوحة تحكم المنصة الموقّعة عبر SSO ثم ينقل المسؤول إلى لوحة التحكم العامة للمنصة.
   */
  const enterPlatformDashboard = useCallback(async () => {
    if (isEntering) return;
    setIsEntering(true);
    try {
      const attemptSso = async (token: string | null) =>
        fetch('/api/admin/auth/sso', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

      let token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      let res = await attemptSso(token);

      // إذا انتهت صلاحية accessToken، دع axios يجدّده ثم أعد المحاولة مرة واحدة
      if (res.status === 401) {
        try {
          await api.get('/platform-admin/me', { silent: true, skipAuthRedirect: true });
          token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
          res = await attemptSso(token);
        } catch {
          // سيُعالج أدناه
        }
      }

      const body = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 403) {
          queryClient.invalidateQueries({ queryKey: ['platform-admin-access'] });
        }
        toast.error(body?.message || 'ليس لديك صلاحية الوصول إلى لوحة تحكم المنصة.');
        return;
      }

      queryClient.invalidateQueries({ queryKey: ['admin-session'] });
      queryClient.invalidateQueries({ queryKey: ['admin-me'] });
      await router.push(body?.redirectTo || '/admin/dashboard');
    } catch {
      toast.error('تعذّر الاتصال بالخادم. حاول مجدداً.');
    } finally {
      setIsEntering(false);
    }
  }, [isEntering, queryClient, router]);

  return {
    isPlatformAdmin: Boolean(userId && data?.isPlatformAdmin),
    role: data?.role ?? null,
    permissions: data?.permissions ?? [],
    isLoading,
    isEntering,
    enterPlatformDashboard,
  };
}

