"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore, type MouseEvent } from "react";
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
const read = () => recall("cookie-consent") ?? "unasked";

/** The answer about visitor statistics: "accepted", "declined", "unasked", or null while only the server has drawn the page. */
export const useConsent = () => useSyncExternalStore(subscribe, read, () => null);
export const hasConsent = () => read() === "accepted";
function answer(value: "accepted" | "declined") {
  remember("cookie-consent", value);
  window.dispatchEvent(new Event("cookie-consent-change"));
}

/** Nothing is measured before a yes, so the question can wait at the foot of the page. Once answered it is gone: the settings and the privacy policy have the choice, and the policy therefore does not ask. */
export function CookieConsent() {
  const consent = useConsent(), pathname = usePathname();
  if (consent !== "unasked" || pathname === "/privacy") return null;
  const reply = (value: "accepted" | "declined") => (event: MouseEvent<HTMLElement>) => {
    event.currentTarget.closest("footer")?.focus({ preventScroll: true }); // the button goes away
    answer(value);
  };
  return (
    <div role="group" aria-labelledby="consent" className="consent">
      <p id="consent">May we measure visits and page speed with Vercel?</p>
      <div className="words">
        <button type="button" className="word word-act" onClick={reply("declined")}>No</button>
        <button type="button" className="word word-act" onClick={reply("accepted")}>Yes</button>
      </div>
    </div>
  );
}

export function StatisticsChoice({ labelledBy }: { labelledBy: string }) {
  const consent = useConsent();
  return <Words labelledBy={labelledBy} value={consent === null ? null : consent === "accepted" ? "accepted" : "declined"} onChange={answer} answers={[["declined", "No"], ["accepted", "Yes"]]} />;
}
