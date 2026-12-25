"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";

const subscribe = (onChange: () => void) => {
  window.addEventListener("cookie-consent-change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("cookie-consent-change", onChange);
    window.removeEventListener("storage", onChange);
  };
};
const read = () => localStorage.getItem("cookie-consent") ?? "unasked";

/** Nothing is measured before a yes, so the question can wait at the foot of the page instead of covering it. */
export function CookieConsent() {
  const consent = useSyncExternalStore(subscribe, read, () => null);
  if (!consent) return <div className="mt-10 min-h-32 md:min-h-12" />;
  const answer = (value: "accepted" | "declined") => {
    localStorage.setItem("cookie-consent", value);
    localStorage.setItem("cookie-preferences", JSON.stringify({ necessary: true, analytics: value === "accepted" }));
    window.dispatchEvent(new Event("cookie-consent-change"));
  };
  return (
    <div className="mt-10 flex min-h-32 flex-col gap-3 md:min-h-12 md:flex-row md:items-center md:justify-between" role="group" aria-label="Visitor statistics">
      <p className="max-w-lg text-muted-foreground">
        {consent === "accepted" ? "Visits and page speed are measured with Vercel, as you allowed." : consent === "declined" ? "Visits and page speed are not measured." : "May we measure visits and page speed with Vercel? Nothing is measured until you say yes."}{" "}
        <Link href="/privacy" className="underline underline-offset-4">Privacy policy</Link>
      </p>
      <div className="flex gap-6">
        {consent !== "declined" && <button type="button" className="cut" onClick={() => answer("declined")}>{consent === "accepted" ? "Stop" : "No"}</button>}
        {consent !== "accepted" && <button type="button" className="cut" onClick={() => answer("accepted")}>Allow</button>}
      </div>
    </div>
  );
}
