"use client";

import { useEffect, useState } from "react";
import { Toast } from "@/components/ui/toast";
import { changeAndFocus } from "@/lib/focus";
import { recall, remember } from "@/lib/remember";
import { day } from "@/lib/stats/bands";

const CLOSED_KEY = "connection-notice-closed";
const ASK_AGAIN_MS = 7 * 86_400_000;

/** Spotify ends every connection after six months. Said in the last month, and again a week after it was closed. */
export function ConnectionNotice({ ends }: { ends: string }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(Date.now() - Number(recall(CLOSED_KEY)) > ASK_AGAIN_MS));
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  const close = () => {
    remember(CLOSED_KEY, String(Date.now()));
    changeAndFocus(() => setShown(false), ".dock > .toast .toast-close"); // of the notice that waited behind this one
  };
  return (
    <Toast label="Connection to Spotify" onClose={close} action={<a href="/auth/callback?action=login">Connect again</a>}>
      Spotify disconnects on {day(ends).replace(" ", "\u00a0")}
    </Toast>
  );
}
