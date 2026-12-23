import React from "react"
import { Mail, MapPin } from "lucide-react"

export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@entrplan.com"

/** قنوات الاتصال الرسمية — مصدر واحد تقرأ منه صفحة التواصل والصفحة الرئيسية */
export const CONTACT_CHANNELS = [
  {
    icon: Mail,
    title: "البريد الإلكتروني للدعم",
    value: SUPPORT_EMAIL,
    href: `mailto:${SUPPORT_EMAIL}`,
    dir: "ltr" as const,
  },
  {
    icon: MapPin,
    title: "المقر الرئيسي للشركة",
    value: "ماليزيا، كوالالمبور",
    href: undefined,
    dir: "rtl" as const,
  },
]

interface ContactChannelsProps {
  className?: string
}

export const ContactChannels: React.FC<ContactChannelsProps> = ({
  className = "",
}) => (
  <div className={`flex flex-col gap-5 ${className}`}>
    {CONTACT_CHANNELS.map((channel) => {
      const Icon = channel.icon
      return (
        <div key={channel.title} className="flex gap-4 items-start">
          <div className="w-10 h-10 bg-brand-blue-light border border-brand-blue-border rounded-lg flex items-center justify-center text-brand-blue shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-ink">{channel.title}</h4>
            {channel.href ? (
              <a
                href={channel.href}
                dir={channel.dir}
                className="inline-block text-sm text-ink-secondary hover:text-brand-blue transition-colors mt-0.5"
              >
                {channel.value}
              </a>
            ) : (
              <span
                className="inline-block text-sm text-ink-secondary mt-0.5"
                dir={channel.dir}
              >
                {channel.value}
              </span>
            )}
          </div>
        </div>
      )
    })}
  </div>
)

export default ContactChannels
