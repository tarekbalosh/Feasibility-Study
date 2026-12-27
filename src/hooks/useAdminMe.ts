import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { getAdminMe, type AdminMe } from '@/services/admin.service';
import type { PlatformPermission } from '@/config/platformPermissions';

/**
 * يجلب هوية مسؤول المنصة الحالي وصلاحياته الفعلية من الخادم.
 */
export function useAdminMe() {
  const query = useQuery<AdminMe, AxiosError>({
    queryKey: ['admin-me'],
    queryFn: async () => {
      const res = await getAdminMe();
      return res.data;
    },
    staleTime: 60_000,
    retry: false,
  });

  const admin = query.data ?? null;
  const isSuperAdmin = admin?.role === 'super_admin';

  const hasPermission = useCallback(
    (permission: PlatformPermission): boolean => {
      if (!admin) return false;
      return admin.role === 'super_admin' || admin.permissions.includes(permission);
    },
    [admin]
  );

  const errorStatus = query.error?.response?.status;
  const isRevoked = Boolean(query.isError && errorStatus === 401);

  return {
    admin,
    isLoading: query.isLoading,
    isError: query.isError,
    isRevoked,
    isSuperAdmin,
    hasPermission,
    refetch: query.refetch,
  };
}
