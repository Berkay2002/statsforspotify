"use client";

import { useSyncExternalStore } from "react";
import { recall, remember } from "@/lib/remember";
import { Words } from "@/components/ui/words";

const subscribe = (onChange: () => void) => {
  window.addEventListener("cookie-consent-change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("cookie-consent-change", onChange);
    window.removeEventListener("storage", onChange);
  };
};
const read = () => (recall("cookie-consent") === "accepted" ? "accepted" : "declined");

/** Whether visits may be measured: "accepted", "declined" (also for whoever never chose), or null while only the server has drawn the page. */
export const useConsent = () => useSyncExternalStore(subscribe, read, () => null);
export const hasConsent = () => read() === "accepted";
function answer(value: "accepted" | "declined") {
  remember("cookie-consent", value);
  window.dispatchEvent(new Event("cookie-consent-change"));
}

/** Nothing asks any more. Goes away together with its line in components/footer.tsx. */
export const CookieConsent = () => null;

export function StatisticsChoice({ labelledBy }: { labelledBy: string }) {
  return <Words labelledBy={labelledBy} value={useConsent()} onChange={answer} answers={[["declined", "Off"], ["accepted", "On"]]} />;
}
