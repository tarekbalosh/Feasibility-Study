import React from "react"
import Link from "next/link"
import clsx from "clsx"
import { ArrowLeft, Clock, Lock } from "lucide-react"
import { Card } from "@/components/ui/Card"
import { Badge } from "@/components/ui/Badge"
import { TOOL_STATUS_LABELS, getToolPath } from "@/config/tools.registry"
import type { ToolDefinition } from "@/types/tool"

interface ToolCardProps {
  tool: ToolDefinition
  /** فهرس البطاقة — يُستخدم لتدرّج ظهور الحركة */
  index?: number
  /** إخفاء قائمة المخرجات (مفيد في الشبكات المضغوطة داخل لوحة التحكم) */
  compact?: boolean
  /** تخطيط أفقي واسع عند عرض أداة واحدة منفردة */
  layout?: "vertical" | "horizontal"
  planId?: string
}

export const ToolCard: React.FC<ToolCardProps> = ({
  tool,
  index = 0,
  compact = false,
  layout = "vertical",
  planId,
}) => {
  const Icon = tool.icon
  const isSoon = tool.status === "soon"

  const statusBadge = isSoon ? (
    <Badge variant="default">{TOOL_STATUS_LABELS.soon}</Badge>
  ) : tool.status === "beta" ? (
    <Badge variant="warning">{TOOL_STATUS_LABELS.beta}</Badge>
  ) : (
    <Badge variant="success">{TOOL_STATUS_LABELS.live}</Badge>
  )

  const toolHref = planId 
    ? `${getToolPath(tool.slug)}?planId=${planId}` 
    : getToolPath(tool.slug);

  if (layout === "horizontal") {
    return (
      <Link
        href={toolHref}
        className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2 rounded-xl"
        style={{ animationDelay: `${index * 60}ms` }}
      >
        <Card
          className={clsx(
            "overflow-hidden card-hover-glow",
            isSoon && "opacity-90"
          )}
        >
          <div className="h-1.5 bg-brand-blue" />

          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* العمود الأساسي: الهوية والوصف وزر البدء */}
            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-3">
                <div
                  className={clsx(
                    "w-12 h-12 rounded-lg flex items-center justify-center shrink-0 border",
                    tool.accent.bg,
                    tool.accent.border,
                    tool.accent.text
                  )}
                >
                  <Icon className="w-6 h-6" />
                </div>
                {statusBadge}
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-xl sm:text-2xl font-bold text-ink group-hover:text-brand-blue transition-colors duration-150">
                  {tool.name}
                </h3>
                <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                  {tool.shortDescription}
                </p>
              </div>

              <div className="mt-auto pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-xs text-ink-muted font-medium">
                  {tool.estimatedMinutes && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {tool.estimatedMinutes} دقائق
                    </span>
                  )}
                  {tool.requiresAuth && (
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      يتطلب حساباً
                    </span>
                  )}
                </div>

                <span
                  className={clsx(
                    "inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-150",
                    isSoon
                      ? "bg-surface-subtle text-ink-muted"
                      : "bg-brand-blue text-white group-hover:bg-brand-blue-hover"
                  )}
                >
                  <span>{isSoon ? "اعرف المزيد" : "ابدأ التحليل الآن"}</span>
                  <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
                </span>
              </div>
            </div>

            {/* العمود الجانبي: أبرز المخرجات */}
            {!compact && tool.highlights && tool.highlights.length > 0 && (
              <div className="md:col-span-5 p-6 sm:p-8 bg-canvas/80 border-t md:border-t-0 md:border-r border-line flex flex-col justify-center gap-4">
                <span className="text-xs font-semibold text-ink-secondary">
                  ما الذي ستحصل عليه؟
                </span>
                <ul className="flex flex-col gap-3">
                  {tool.highlights.map((highlight) => (
                    <li
                      key={highlight}
                      className="flex items-start gap-2.5 text-sm text-ink leading-snug"
                    >
                      <span className="mt-1.5 w-2 h-2 rounded-full bg-brand-blue shrink-0" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      </Link>
    )
  }

  return (
    <Link
      href={toolHref}
      className="group block h-full focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 rounded-xl"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <Card
        className={clsx(
          "h-full flex flex-col overflow-hidden card-hover-glow",
          isSoon && "opacity-90"
        )}
      >
        {/* شريط لوني علوي */}
        <div className={clsx("h-1.5 bg-gradient-to-l", tool.accent.gradient)} />

        <div className="p-6 flex flex-col gap-4 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div
              className={clsx(
                "w-12 h-12 rounded-lg flex items-center justify-center shrink-0 border",
                tool.accent.bg,
                tool.accent.border,
                tool.accent.text
              )}
            >
              <Icon className="w-6 h-6" />
            </div>
            {statusBadge}
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-lg font-bold text-slate-900 group-hover:text-indigo-600 transition-colors duration-150">
              {tool.name}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {tool.shortDescription}
            </p>
          </div>

          {!compact && tool.highlights && tool.highlights.length > 0 && (
            <ul className="flex flex-col gap-1.5 mt-1">
              {tool.highlights.map((highlight) => (
                <li
                  key={highlight}
                  className="flex items-center gap-2 text-xs text-slate-500"
                >
                  <span
                    className={clsx(
                      "w-1.5 h-1.5 rounded-full shrink-0",
                      tool.accent.dot
                    )}
                  />
                  {highlight}
                </li>
              ))}
            </ul>
          )}

          {/* تذييل البطاقة */}
          <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs text-slate-400">
              {tool.estimatedMinutes && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {tool.estimatedMinutes} دقائق
                </span>
              )}
              {tool.requiresAuth && (
                <span className="inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  يتطلب حساباً
                </span>
              )}
            </div>
            <span
              className={clsx(
                "inline-flex items-center gap-1 text-sm font-semibold transition-transform duration-150 group-hover:-translate-x-1",
                isSoon ? "text-slate-400" : tool.accent.text
              )}
            >
              {isSoon ? "اعرف المزيد" : "ابدأ الآن"}
              <ArrowLeft className="w-4 h-4" />
            </span>
          </div>
        </div>
      </Card>
    </Link>
  )
}

export default ToolCard
