import React, { useMemo, useState } from "react";
import { withAdminAuth } from "@/lib/adminAuth";
import Head from "next/head";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import clsx from "clsx";
import { toast } from "react-hot-toast";
import { AdminLayout } from "@/layouts/AdminLayout";
import { getTools, updateToolStatus } from "@/services/admin.service";
import { useAdminMe } from "@/hooks/useAdminMe";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { getAllTools, TOOL_STATUS_LABELS } from "@/config/tools.registry";
import { formatNumber } from "@/utils/formatters";

type FilterMode = "all" | "enabled" | "disabled";

interface DbToolRow {
  slug: string;
  name: string;
  description: string;
  isEnabled: boolean;
  accessLevel: string;
  comingSoon: boolean;
  usageCount?: number;
}

export default function AdminTools() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAdminMe();
  const canManageTools = hasPermission("tools.manage");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [search, setSearch] = useState("");
  const [updatingSlug, setUpdatingSlug] = useState<string | null>(null);
  const [pendingDisableSlug, setPendingDisableSlug] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-tools"],
    queryFn: getTools,
  });

  const registryTools = getAllTools();
  const toolStats = data?.data || [];
  const dbTools: DbToolRow[] = data?.tools || [];

  const mergedTools = useMemo(() => {
    const dbMap = new Map(dbTools.map((t) => [t.slug, t]));
    return registryTools.map((tool) => {
      const dbRow = dbMap.get(tool.slug);
      const stats = toolStats.find((s: any) => s.toolSlug === tool.slug);
      const usageCount = dbRow?.usageCount ?? stats?._count?.id ?? 0;
      const isEnabled = dbRow ? dbRow.isEnabled : true;
      return {
        ...tool,
        isEnabled,
        usageCount,
      };
    });
  }, [registryTools, dbTools, toolStats]);

  const enabledCount = mergedTools.filter((t) => t.isEnabled).length;
  const totalCount = mergedTools.length;

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedTools.filter((tool) => {
      if (filter === "enabled" && !tool.isEnabled) return false;
      if (filter === "disabled" && tool.isEnabled) return false;
      if (q) {
        return (
          tool.name.toLowerCase().includes(q) ||
          tool.shortDescription.toLowerCase().includes(q) ||
          tool.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [mergedTools, filter, search]);

  const executeToggle = async (slug: string, nextEnabled: boolean) => {
    if (updatingSlug) return;
    setUpdatingSlug(slug);

    // Optimistic update
    const previousCache = queryClient.getQueryData(["admin-tools"]);
    queryClient.setQueryData(["admin-tools"], (old: any) => {
      if (!old) return old;
      const oldTools: DbToolRow[] = old.tools || [];
      const exists = oldTools.some((t) => t.slug === slug);
      const nextTools = exists
        ? oldTools.map((t) =>
            t.slug === slug ? { ...t, isEnabled: nextEnabled } : t
          )
        : [
            ...oldTools,
            {
              slug,
              name: slug,
              description: "",
              isEnabled: nextEnabled,
              accessLevel: "public",
              comingSoon: false,
            },
          ];
      return { ...old, tools: nextTools };
    });

    try {
      await updateToolStatus(slug, nextEnabled);
      toast.success(
        nextEnabled ? "تم تفعيل الأداة بنجاح" : "تم تعطيل الأداة بنجاح"
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-tools"] }),
        queryClient.invalidateQueries({ queryKey: ["public-tools"] }),
      ]);
    } catch (err: any) {
      queryClient.setQueryData(["admin-tools"], previousCache);
      toast.error(
        err?.response?.data?.message || "تعذّر تحديث حالة الأداة. يرجى المحاولة مرة أخرى."
      );
    } finally {
      setUpdatingSlug(null);
    }
  };

  const handleToggleClick = (slug: string, currentEnabled: boolean) => {
    if (updatingSlug) return;
    if (currentEnabled) {
      setPendingDisableSlug(slug);
    } else {
      void executeToggle(slug, true);
    }
  };

  return (
    <AdminLayout>
      <Head>
        <title>الأدوات - لوحة الإدارة</title>
      </Head>

      <div className="space-y-6" dir="rtl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">الأدوات</h1>
            <p className="text-gray-500 mt-1">إدارة أدوات المنصة المتاحة</p>
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 shadow-sm text-sm font-bold text-slate-700 self-start sm:self-auto">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>
              {formatNumber(enabledCount)} مفعّلة من {formatNumber(totalCount)}
            </span>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { key: "all", label: "الكل" },
                { key: "enabled", label: "مفعّلة" },
                { key: "disabled", label: "معطّلة" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={clsx(
                  "px-4 py-1.5 rounded-lg text-xs font-bold transition-all",
                  filter === tab.key
                    ? "bg-white text-indigo-600 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم الأداة أو المعرّف..."
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTools.map((tool) => {
            const isUpdating = updatingSlug === tool.slug;

            return (
              <Card
                key={tool.slug}
                className={clsx(
                  "p-6 flex flex-col h-full transition-all duration-200",
                  !tool.isEnabled && "bg-slate-50/80 border-slate-200/80"
                )}
              >
                <div className={clsx(!tool.isEnabled && "opacity-60 transition-opacity")}>
                  <div className="flex justify-between items-start mb-4 gap-2">
                    <div className={`p-3 rounded-lg ${tool.accent.bg} ${tool.accent.text}`}>
                      <tool.icon size={24} />
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      {(tool.status === "soon" || tool.status === "beta") && (
                        <Badge variant={tool.status === "beta" ? "warning" : "default"}>
                          {TOOL_STATUS_LABELS[tool.status]}
                        </Badge>
                      )}
                      <span
                        className={clsx(
                          "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold",
                          tool.isEnabled
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                            : "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20"
                        )}
                      >
                        {tool.isEnabled ? "مفعّلة" : "معطّلة"}
                      </span>
                    </div>
                  </div>

                  <h3 className="text-lg font-bold text-gray-900 mb-2">
                    {tool.name}
                  </h3>
                  <p className="text-sm text-gray-500 mb-6">
                    {tool.shortDescription}
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 pt-4 border-t border-gray-100 mt-auto">
                  <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                    <span className="text-sm font-semibold text-slate-700">
                      حالة التفعيل
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={tool.isEnabled}
                      aria-label={tool.isEnabled ? `تعطيل ${tool.name}` : `تفعيل ${tool.name}`}
                      title={!canManageTools ? "تحتاج صلاحية تفعيل وتعطيل الأدوات" : undefined}
                      disabled={!canManageTools || Boolean(updatingSlug)}
                      onClick={() => canManageTools && handleToggleClick(tool.slug, tool.isEnabled)}
                      className={clsx(
                        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A4BE6] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed",
                        tool.isEnabled ? "bg-emerald-500" : "bg-slate-300"
                      )}
                    >
                      <span
                        className={clsx(
                          "pointer-events-none inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                          tool.isEnabled ? "-translate-x-5" : "translate-x-0"
                        )}
                      >
                        {isUpdating && (
                          <Loader2 className="w-3 h-3 text-indigo-600 animate-spin" />
                        )}
                      </span>
                    </button>
                  </div>

                  <div className={clsx("flex flex-col gap-2", !tool.isEnabled && "opacity-60")}>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-500">حالة الدخول:</span>
                      <span
                        className={
                          tool.requiresAuth
                            ? "text-amber-600 font-medium"
                            : "text-emerald-600 font-medium"
                        }
                      >
                        {tool.requiresAuth ? "يتطلب تسجيل" : "متاح للجميع"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-500">مرات الاستخدام:</span>
                      <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                        {isLoading ? "..." : formatNumber(tool.usageCount)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-sm mt-1">
                      <span className="text-gray-400 font-mono text-xs truncate max-w-full">
                        {tool.slug}
                      </span>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {filteredTools.length === 0 && (
          <div className="text-center py-12 bg-white rounded-2xl border border-gray-200 text-sm text-gray-500">
            لا توجد أدوات مطابقة للبحث أو الفلتر المحدد.
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDisableSlug)}
        onCancel={() => setPendingDisableSlug(null)}
        onConfirm={() => {
          const target = pendingDisableSlug;
          setPendingDisableSlug(null);
          if (target) void executeToggle(target, false);
        }}
        title="تعطيل الأداة"
        message="سيتم إخفاء الأداة عن جميع المستخدمين فورًا. هل تريد المتابعة؟"
        confirmLabel="تعطيل الأداة"
        cancelLabel="إلغاء"
        variant="warning"
        primaryAction="cancel"
      />
    </AdminLayout>
  );
}

export const getServerSideProps = withAdminAuth();
