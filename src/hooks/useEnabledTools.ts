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
      const res = await api.get("/tools?includeDisabled=1", { skipToast: true, silent: true });
      return res.data?.data ?? [];
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const enabledSlugs = useMemo(() => {
    // لا نفعّل أي أداة قبل تأكيد الخادم أنها مفعّلة (fail-closed)،
    // حتى لا تصبح أداة معطّلة متاحة للوصول قبل رد الخادم.
    if (!data) return EMPTY_SLUGS;
    return new Set(data.filter((t) => t.isEnabled).map((t) => t.slug));
  }, [data]);

  const disabledSlugs = useMemo(() => {
    if (!data) return EMPTY_SLUGS;
    return new Set(data.filter((t) => !t.isEnabled).map((t) => t.slug));
  }, [data]);

  const isToolEnabled = useCallback(
    (slug?: string | null): boolean => {
      if (!slug) return false;
      const clean = slug.trim().toLowerCase();
      return enabledSlugs.has(clean);
    },
    [enabledSlugs]
  );

  const isToolDisabled = useCallback(
    (slug?: string | null): boolean => {
      if (!slug || !isFetched) return false;
      const clean = slug.trim().toLowerCase();
      return disabledSlugs.has(clean);
    },
    [disabledSlugs, isFetched]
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
    disabledSlugs,
    isToolEnabled,
    isToolDisabled,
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
