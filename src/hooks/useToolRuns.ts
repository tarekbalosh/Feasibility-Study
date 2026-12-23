import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "react-hot-toast"
import * as toolRunsService from "@/services/toolRuns.service"
import type { ToolRunSummary } from "@/types/toolRun"

export const TOOL_RUNS_KEY = ["tool-runs"] as const

/**
 * تحليلات مساحة العمل المحفوظة — من كل الأدوات.
 * enabled يمنع النداء قبل وجود جلسة: المسار محروس بمساحة العمل،
 * فنداؤه بلا رمز دخول ضجيج شبكة ورسائل 401 بلا فائدة.
 */
export const useToolRuns = (options?: { enabled?: boolean; planId?: string }) =>
  useQuery<ToolRunSummary[]>({
    queryKey: [...TOOL_RUNS_KEY, options?.planId].filter(Boolean),
    queryFn: () => toolRunsService.listToolRuns({ planId: options?.planId }),
    enabled: options?.enabled ?? true,
    staleTime: 30_000,
  })

/** تعديل بيانات العرض للتحليل (العنوان/الملخص/القسم) */
export const useUpdateToolRunMeta = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: { title?: string; summary?: string | null; departmentId?: string | null }
    }) => toolRunsService.updateToolRunMeta(id, payload),
    onSuccess: () => {
      toast.success("تم تحديث البيانات بنجاح")
      queryClient.invalidateQueries({ queryKey: TOOL_RUNS_KEY })
      queryClient.invalidateQueries({ queryKey: ["plans"] })
      queryClient.invalidateQueries({ queryKey: ["orgOverview"] })
      queryClient.invalidateQueries({ queryKey: ["org-overview"] })
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || "تعذّر حفظ التعديلات. حاول مرة أخرى.")
    },
  })
}

/** حذف تحليل محفوظ */
export const useDeleteToolRun = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => toolRunsService.deleteToolRun(id),
    onSuccess: () => {
      toast.success("تم الحذف بنجاح")
      queryClient.invalidateQueries({ queryKey: TOOL_RUNS_KEY })
      queryClient.invalidateQueries({ queryKey: ["plans"] })
      queryClient.invalidateQueries({ queryKey: ["workspace-goals"] })
      queryClient.invalidateQueries({ queryKey: ["workspace-tasks"] })
      queryClient.invalidateQueries({ queryKey: ["workspace-task-counts"] })
      queryClient.invalidateQueries({ queryKey: ["orgOverview"] })
      queryClient.invalidateQueries({ queryKey: ["org-overview"] })
    },
    onError: () => {
      toast.error("تعذّر الحذف. حاول مرة أخرى.")
    },
  })
}
