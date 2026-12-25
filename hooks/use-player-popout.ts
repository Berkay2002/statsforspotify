"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { APP_NAME } from "@/lib/constants";

type PictureInPictureWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options: { width: number; height: number }) => Promise<Window>;
  };
};

export function usePlayerPopout() {
  const [popout, setPopout] = useState<Window | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<Window | null>(null);
  const opening = useRef(false);
  const mounted = useRef(false);

  const close = useCallback(() => {
    active.current?.close();
    active.current = null;
    setPopout(null);
  }, []);

  useEffect(() => {
    mounted.current = true;
    const closeOnLeave = () => active.current?.close();
    window.addEventListener("pagehide", closeOnLeave);
    return () => {
      mounted.current = false;
      window.removeEventListener("pagehide", closeOnLeave);
      active.current?.close();
      active.current = null;
    };
  }, []);

  const open = useCallback(async () => {
    if (active.current && !active.current.closed) {
      active.current.focus();
      return;
    }
    if (opening.current) return;
    const api = (window as PictureInPictureWindow).documentPictureInPicture;
    if (!api) return;
    opening.current = true;
    setError(null);
    let child: Window | null = null;
    try {
      // Called directly by the user's button click, preserving browser activation.
      child = await api.requestWindow({ width: 360, height: 480 });
      if (!mounted.current || child.closed) {
        child.close();
        return;
      }
      const doc = child.document;
      doc.title = `Now playing, ${APP_NAME}`;
      doc.documentElement.className = document.documentElement.className;
      doc.documentElement.style.cssText = document.documentElement.style.cssText;
      doc.documentElement.lang = document.documentElement.lang;
      doc.body.className = document.body.className;
      const base = doc.createElement("base");
      base.href = document.baseURI;
      doc.head.append(base);
      for (const sheet of Array.from(document.styleSheets)) {
        // A file stays a file: its own address is what the fonts in it are found from
        const copy = doc.createElement(sheet.href ? "link" : "style");
        if (sheet.href) Object.assign(copy, { rel: "stylesheet", href: sheet.href });
        else copy.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join("\n");
        doc.head.append(copy);
      }
      active.current = child;
      child.addEventListener("pagehide", () => {
        if (active.current !== child) return;
        active.current = null;
        if (mounted.current) setPopout(null);
      }, { once: true });
      setPopout(child);
    } catch {
      child?.close();
      if (mounted.current) setError("The small window could not open. Allow picture-in-picture in your browser, then try again.");
    } finally {
      opening.current = false;
    }
  }, []);

  // Only asked for once something plays, so never on the server
  const supported = typeof window !== "undefined" && "documentPictureInPicture" in window;
  return { popout, open, close, error, supported };
}
