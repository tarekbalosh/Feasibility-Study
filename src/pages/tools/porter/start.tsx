import React from "react";
import Head from "next/head";
import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import { WorkspaceGuard } from "@/components/workspace/WorkspaceGuard"
import { ToolRouteGuard } from "@/components/tools/ToolRouteGuard";
import { DashboardLayout } from "@/layouts/DashboardLayout";

const PorterTool = dynamic(() => import("@/components/tools/porter/PorterTool"), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen flex items-center justify-center bg-slate-50" dir="rtl">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-10 h-10 text-teal-600 animate-spin" />
        <p className="text-sm text-slate-500 font-medium">جارٍ تحميل أداة تحليل قوى بورتر...</p>
      </div>
    </div>
  ),
});

export default function PorterStartPage() {
  return (
    <WorkspaceGuard>
      <DashboardLayout>
        <Head>
          <title>مشغّل أداة تحليل قوى بورتر | Enterplan</title>
          <meta name="robots" content="noindex" />
        </Head>
        <ToolRouteGuard slug="porter">
          <PorterTool />
        </ToolRouteGuard>
      </DashboardLayout>
    </WorkspaceGuard>
  );
}
