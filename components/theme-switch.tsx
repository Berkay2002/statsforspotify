"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

/** For visitors without an account menu. CSS picks the icon and its spoken name, so that they are right before React is there. */
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" className="theme-switch" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <span className="dark:hidden"><Moon aria-hidden /><span className="sr-only">Dark mode</span></span>
      <span className="hidden dark:inline"><Sun aria-hidden /><span className="sr-only">Light mode</span></span>
    </button>
  );
}
