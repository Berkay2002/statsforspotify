"use client";

import { useRef, useState } from "react";
import { Words } from "@/components/ui/words";

export type Visibility = "public" | "followers" | "private";

/** Saves at once. The choices are sent one after the other, so that the last one is the one that stays. */
export function PrivacyChoice({ labelledBy, saved }: { labelledBy: string; saved: Visibility }) {
  const [choice, setChoice] = useState(saved);
  const [failed, setFailed] = useState(false);
  const wanted = useRef(saved), stored = useRef(saved), queue = useRef(Promise.resolve());

  const choose = (value: Visibility) => {
    setChoice(value);
    setFailed(false);
    wanted.current = value;
    queue.current = queue.current.then(async () => {
      if (value !== wanted.current) return; // another choice has been made since
      const response = await fetch("/api/user/privacy", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stats_visibility: value }),
      }).catch(() => null);
      if (response?.ok) { stored.current = value; return; }
      if (value !== wanted.current) return;
      wanted.current = stored.current;
      setChoice(stored.current);
      setFailed(true);
    });
  };

  return (
    <>
      <Words labelledBy={labelledBy} value={choice} onChange={choose} answers={[["public", "Everyone"], ["followers", "Only friends"], ["private", "Only me"]]} />
      {failed && <p role="alert" className="settings-fault">Your choice was not saved. Reload the page and try again.</p>}
    </>
  );
}
