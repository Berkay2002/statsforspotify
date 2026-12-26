import type { Metadata, Viewport } from "next";
import { Special_Gothic, Special_Gothic_Condensed_One } from "next/font/google";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider"
import { AnalyticsWrapper } from "@/components/analytics-wrapper"
import { OfflinePage } from "@/components/offline-page"
import { APP_DESCRIPTION, APP_NAME, BACKGROUND } from "@/lib/constants"

// Only the subsets named here are fetched in advance. The others are still there for the names that need them.
const text = Special_Gothic({ subsets: ["latin"], axes: ["wdth"], variable: "--font-text", display: "swap" });
const condensed = Special_Gothic_Condensed_One({ subsets: ["latin"], weight: "400", variable: "--font-condensed", display: "swap" });

export const metadata: Metadata = {
  title: `${APP_NAME}: your top lists for Spotify`,
  description: APP_DESCRIPTION,
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: APP_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  colorScheme: "light dark", // for a page that is not found: Next sends it empty, without our CSS, and it should not be white at night until the browser has filled it
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BACKGROUND.light },
    { media: "(prefers-color-scheme: dark)", color: BACKGROUND.dark },
  ],
};

/** Whoever has chosen another theme than the device's has the right colour round the page from the first paint. BarColor in ThemeProvider takes over from there. */
const CHOSEN_BAR = `try{const c=${JSON.stringify(BACKGROUND)}[localStorage.getItem("theme")];if(c)document.querySelectorAll("meta[name=theme-color]").forEach(m=>{m.content=c})}catch{}`;

/** Whoever scrolls before our own code is there has decided where the page stands: KeepPlace then leaves it alone. */
const MOVED = `for(const n of ["wheel","touchstart","pointerdown","keydown"])addEventListener(n,()=>{window.moved=true},{once:true,passive:true})`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${text.variable} ${condensed.variable}`}
    >
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans antialiased">
          <script dangerouslySetInnerHTML={{ __html: `${CHOSEN_BAR};${MOVED}` }} />
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            {children}
            <AnalyticsWrapper />
            <OfflinePage />
          </ThemeProvider>
      </body>
    </html>
  );
}
