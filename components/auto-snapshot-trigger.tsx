"use client";

import { useEffect, useRef } from "react";
import { SPARKLINE_CACHE_INVALIDATION_EVENT_NAME } from "@/components/charts/sparkline-cache";

/**
 * Auto-triggers snapshot collection when dashboard loads
 * Runs only once per page load and respects 24-hour interval on server
 * Shows success toast and invalidates caches after successful collection
 */
export function AutoSnapshotTrigger() {
  const hasTriggered = useRef(false);

  useEffect(() => {
    // Only trigger once per page load
    if (hasTriggered.current) return;
    hasTriggered.current = true;

    // Trigger snapshot collection in the background
    fetch("/api/snapshot", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    })
      .then((response) => response.json())
      .then((snapshotResult) => {
        if (snapshotResult.success && !snapshotResult.skipped) {
          // Invalidate sparkline cache
          window.dispatchEvent(new CustomEvent(SPARKLINE_CACHE_INVALIDATION_EVENT_NAME));
        }
      })
      .catch((caughtError) => {
        // Silent fail - don't interrupt user experience
        console.error("Auto-snapshot failed:", caughtError);
      });
  }, []);

  // No UI - this is invisible to the user
  return null;
}
