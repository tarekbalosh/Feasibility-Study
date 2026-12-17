import "@/styles/globals.css"
import type { AppProps } from "next/app"
import Head from "next/head"
import { AuthProvider } from "@/context/AuthContext"
import { WorkspaceProvider } from "@/context/WorkspaceContext"
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Toaster } from "react-hot-toast"
import MicrosoftClarity from "@/components/MicrosoftClarity"
import { Plus_Jakarta_Sans, IBM_Plex_Sans_Arabic, JetBrains_Mono } from 'next/font/google'

// Enterplan typography (brand identity §4):
// Latin → Plus Jakarta Sans · Arabic → IBM Plex Sans Arabic · Data/IDs → JetBrains Mono
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
})

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
})

const BRAND_FONT_STACK = `${jakarta.style.fontFamily}, ${plexArabic.style.fontFamily}, sans-serif`

import { ChatProvider } from "@/context/ChatContext"
import { CallProvider } from "@/context/CallContext"
import { FloatingCallWindow } from "@/components/chat/FloatingCallWindow"
import { IncomingCallModal } from "@/components/chat/IncomingCallModal"

export default function App({ Component, pageProps }: AppProps) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  }))

  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
        <meta name="theme-color" content="#F8F9FA" />
      </Head>
      {/* Microsoft Clarity — يُحمَّل في الإنتاج فقط */}
      <MicrosoftClarity />
      {/* تعريف متغيرات الخطوط على :root حتى تصل للـ portals والنوافذ المنبثقة أيضاً */}
      <style jsx global>{`
        :root {
          --font-jakarta: ${jakarta.style.fontFamily};
          --font-plex-arabic: ${plexArabic.style.fontFamily};
          --font-jetbrains: ${jetbrains.style.fontFamily};
        }
      `}</style>
      <div className="font-sans">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
        {/* حالة مساحة العمل تعتمد على الجلسة، فتُركَّب داخل AuthProvider */}
        <WorkspaceProvider>
          <ChatProvider>
            <CallProvider>
              <Component {...pageProps} />
              <FloatingCallWindow />
              <IncomingCallModal />
            </CallProvider>
          </ChatProvider>
        </WorkspaceProvider>
        {/* التنبيهات المنبثقة — تستهلكها الخدمات والهوكس عبر toast.* */}
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              fontFamily: BRAND_FONT_STACK,
              direction: "rtl",
              fontSize: "14px",
              color: "#1C2434",
              background: "#FFFFFF",
              border: "1px solid #E2E6ED",
              borderRadius: "12px",
              boxShadow: "0 4px 12px -2px rgba(28, 36, 52, 0.06)",
            },
            success: { iconTheme: { primary: "#10B981", secondary: "#FFFFFF" } },
            error: { iconTheme: { primary: "#EF4444", secondary: "#FFFFFF" } },
            duration: 4000,
          }}
        />

      </AuthProvider>
    </QueryClientProvider>
    </div>
    </>
  )
}
