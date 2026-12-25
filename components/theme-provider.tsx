"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

/** The browser's own bar follows the theme that is chosen here, not the phone's. The server sends the dark one, the default. */
function BarColor() {
  const { resolvedTheme } = useTheme()
  React.useEffect(() => {
    if (resolvedTheme) document.querySelector("meta[name=theme-color]")?.setAttribute("content", resolvedTheme === "dark" ? "#3a0a18" : "#ffc9d3")
  }, [resolvedTheme])
  return null
}

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}><BarColor />{children}</NextThemesProvider>
}
