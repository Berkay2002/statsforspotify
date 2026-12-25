"use client";

import { useSyncExternalStore } from "react";
import { Words } from "@/components/ui/words";

const subscribe = (onChange: () => void) => {
  window.addEventListener("cookie-consent-change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("cookie-consent-change", onChange);
    window.removeEventListener("storage", onChange);
  };
};
const read = () => localStorage.getItem("cookie-consent") ?? "unasked";

/** The answer about visitor statistics: "accepted", "declined", "unasked", or null while only the server has drawn the page. */
export const useConsent = () => useSyncExternalStore(subscribe, read, () => null);
export const hasConsent = () => read() === "accepted";
function answer(value: "accepted" | "declined") {
  localStorage.setItem("cookie-consent", value);
  window.dispatchEvent(new Event("cookie-consent-change"));
}

/** Nothing is measured before a yes, so the question can wait at the foot of the page. Once answered it is gone: the settings and the privacy policy have the choice. */
export function CookieConsent() {
  if (useConsent() !== "unasked") return null;
  return (
    <div role="group" aria-labelledby="consent" className="consent">
      <p id="consent">May we measure visits and page speed with Vercel?</p>
      <div className="words">
        <button type="button" className="word word-act" onClick={() => answer("declined")}>No</button>
        <button type="button" className="word word-act" onClick={() => answer("accepted")}>Yes</button>
      </div>
    </div>
  );
}

export function StatisticsChoice({ labelledBy }: { labelledBy: string }) {
  const consent = useConsent();
  return <Words labelledBy={labelledBy} value={consent === null ? null : consent === "accepted" ? "accepted" : "declined"} onChange={answer} answers={[["declined", "No"], ["accepted", "Yes"]]} />;
}
