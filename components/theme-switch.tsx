"use client";

import { useTheme } from "next-themes";

/** For visitors without an account menu. CSS picks the words, so that they are right before React is there. */
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" className="nav-link theme-switch" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
      <span className="dark:hidden">Dark mode</span><span className="hidden dark:inline">Light mode</span>
    </button>
  );
}
