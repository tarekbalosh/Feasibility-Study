import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import api from "@/lib/axios";

export interface PublicToolInfo {
  slug: string;
  name: string;
  description: string;
  isEnabled: boolean;
  accessLevel: string;
  comingSoon: boolean;
  updatedAt?: string;
}

const EMPTY_SLUGS: Set<string> = new Set();

export function useEnabledTools() {
  const { data, isLoading, isFetched, refetch } = useQuery<PublicToolInfo[]>({
    queryKey: ["public-tools"],
    queryFn: async () => {
      const res = await api.get("/tools", { skipToast: true, silent: true });
      return res.data?.data ?? [];
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const enabledSlugs = useMemo(() => {
    // لا نعرض أي أداة قبل تأكيد الخادم أنها مفعّلة (أثناء التحميل أو عند فشل الطلب)،
    // حتى لا تظهر الأدوات التي عطّلها المسؤول من لوحة الإدارة.
    if (!data) return EMPTY_SLUGS;
    return new Set(data.map((t) => t.slug));
  }, [data]);

  const isToolEnabled = useCallback(
    (slug?: string | null): boolean => {
      if (!slug) return false;
      const clean = slug.trim().toLowerCase();
      return enabledSlugs.has(clean);
    },
    [enabledSlugs]
  );

  const filterEnabledTools = useCallback(
    <T extends { slug: string }>(tools: T[]): T[] => {
      return tools.filter((t) => enabledSlugs.has(t.slug));
    },
    [enabledSlugs]
  );

  return {
    tools: data ?? [],
    enabledSlugs,
    isToolEnabled,
    filterEnabledTools,
    isLoading,
    isFetched,
    refetch,
  };
}

export function useIsAdminSession() {
  const { data, isLoading } = useQuery<boolean>({
    queryKey: ["admin-session"],
    queryFn: async () => {
      try {
        const res = await axios.get("/api/admin/session");
        return Boolean(res.data?.isAdmin);
      } catch {
        return false;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  return { isAdmin: Boolean(data), isLoading };
}
