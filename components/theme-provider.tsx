"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"
import { BACKGROUND } from "@/lib/constants"

/** The browser's own bar follows the device until a theme is chosen, and then that one. The script in app/layout.tsx does the same before the first paint. */
function BarColor() {
  const { theme } = useTheme()
  React.useEffect(() => {
    const paint = () => {
      for (const meta of document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]")) {
        meta.content = theme === "light" || theme === "dark" ? BACKGROUND[theme] : BACKGROUND[meta.media.includes("dark") ? "dark" : "light"]
      }
    }
    paint()
    const added = new MutationObserver(paint) // React may put in the tags of a page later than this
    added.observe(document.head, { childList: true })
    return () => added.disconnect()
  }, [theme])
  return null
}

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}><BarColor />{children}</NextThemesProvider>
}
