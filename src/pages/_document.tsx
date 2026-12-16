import { Html, Head, Main, NextScript } from "next/document"

export default function Document() {
  return (
    <Html lang="ar" dir="rtl">
      <Head>
        {/* Enterplan app icon — doorway mark only (brand identity §5.3) */}
        <link rel="icon" type="image/svg+xml" href="/enterplan-mark.svg" />
        <link rel="alternate icon" href="/favicon.ico" />
        <link rel="apple-touch-icon" href="/logo-enterplan.jpeg" />
        <meta name="google-site-verification" content="4yuhJAOHqXg6Ygh9TeHCR-1pL03D1mnxfTJ-7_aSWO8" />
        {/* TODO: Re-add sameAs with real profile URLs inside Organization schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": "https://www.corelogic-system.my/#organization",
                  "name": "CoreLogic Systems",
                  "url": "https://www.corelogic-system.my/",
                  "logo": "https://www.corelogic-system.my/corelogic_logo.png",
                  "email": "contact@corelogic-system.my",
                  "address": {
                    "@type": "PostalAddress",
                    "streetAddress": "Menara IQ, Tun Razak Exchange",
                    "addressLocality": "Kuala Lumpur",
                    "addressCountry": "MY"
                  }
                },
                {
                  "@type": "WebApplication",
                  "@id": "https://feasibilitysuite.com/#software",
                  "name": "Enterplan",
                  "url": "https://feasibilitysuite.com",
                  "description": "منصة SaaS متكاملة لإعداد الخطط الاستراتيجية ودراسات الجدوى",
                  "applicationCategory": "BusinessApplication",
                  "operatingSystem": "All",
                  "creator": {
                    "@id": "https://www.corelogic-system.my/#organization"
                  },
                  "publisher": {
                    "@id": "https://www.corelogic-system.my/#organization"
                  }
                }
              ]
            })
          }}
        />
      </Head>
      <body className="bg-canvas text-ink font-sans antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
