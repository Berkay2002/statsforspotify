"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { hasConsent, useConsent } from "@/components/ui/cookies";

/** Vercel's scripts load only once somebody has turned measuring on. They stay in the page when it is turned off again, so every message is asked about once more. */
export function AnalyticsWrapper() {
  if (useConsent() !== "accepted") return null;
  return (
    <>
      <Analytics beforeSend={(event) => (hasConsent() ? event : null)} />
      <SpeedInsights beforeSend={(event) => (hasConsent() ? event : null)} />
    </>
  );
}
