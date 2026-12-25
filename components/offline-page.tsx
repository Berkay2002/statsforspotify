"use client";

import { useEffect } from "react";

/** The switch. Set to false, every browser throws the worker away on its next visit. */
const ON = true;

/** Gets the worker of app/sw.js, which shows a page of ours when there is no connection. */
export function OfflinePage() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    const done = ON ? navigator.serviceWorker.register("/sw.js") : navigator.serviceWorker.getRegistrations().then((all) => Promise.all(all.map((one) => one.unregister())));
    done.catch(() => {}); // a browser that refuses shows its own page, as before
  }, []);
  return null;
}
