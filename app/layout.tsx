import type { Metadata, Viewport } from "next";
import { Special_Gothic, Special_Gothic_Condensed_One } from "next/font/google";
import "./globals.css";

import { ThemeProvider } from "@/components/theme-provider"
import { QueryProvider } from "@/components/query-provider"
import { AnalyticsWrapper } from "@/components/analytics-wrapper"
import { SpotifyPlayerProvider } from "@/lib/spotify/player-context"

const text = Special_Gothic({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-text", display: "swap" });
const condensed = Special_Gothic_Condensed_One({ subsets: ["latin", "latin-ext"], weight: "400", variable: "--font-condensed", display: "swap" });

export const metadata: Metadata = {
  title: "Stats for Spotify",
  description: "Saves your Spotify top lists every day, and shows who climbed, who fell and who came back.",
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Stats for Spotify',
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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffc9d3" },
    { media: "(prefers-color-scheme: dark)", color: "#3a0a18" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${text.variable} ${condensed.variable} dark`} // the default theme, also without JavaScript
    >
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans antialiased">
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            enableSystem
            disableTransitionOnChange
          >
            <QueryProvider>
              <SpotifyPlayerProvider>
                {children}
              </SpotifyPlayerProvider>
            </QueryProvider>
            <AnalyticsWrapper />
          </ThemeProvider>
      </body>
    </html>
  );
}
