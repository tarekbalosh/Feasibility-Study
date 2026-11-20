import React from "react";
import { ShieldAlert } from "lucide-react";
import { getToolBySlug } from "@/config/tools.registry";
import { useEnabledTools, useIsAdminSession } from "@/hooks/useEnabledTools";
import { ToolUnavailableView } from "./ToolUnavailableView";

interface ToolRouteGuardProps {
  slug: string;
  children: React.ReactNode;
}

export const ToolRouteGuard: React.FC<ToolRouteGuardProps> = ({
  slug,
  children,
}) => {
  const { isToolEnabled, isFetched } = useEnabledTools();
  const { isAdmin, isLoading: isAdminLoading } = useIsAdminSession();

  const tool = getToolBySlug(slug);
  const enabled = isToolEnabled(slug);

  // انتظر اكتمال الجلب الأولي لحالة الأدوات وجلسة الأدمن فقط إذا كانت الأداة غير مفعّلة
  if (!isFetched || (!enabled && isAdminLoading)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center" dir="rtl">
        <div className="w-8 h-8 rounded-full border-2 border-[#5452F6] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!enabled && !isAdmin) {
    return <ToolUnavailableView toolName={tool?.name} />;
  }

  return (
    <>
      {!enabled && isAdmin && (
        <div
          dir="rtl"
          className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-bold text-amber-800 flex items-center justify-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
          <span>معاينة المسؤول — هذه الأداة معطّلة حاليًا للمستخدمين</span>
        </div>
      )}
      {children}
    </>
  );
};

export default ToolRouteGuard;
