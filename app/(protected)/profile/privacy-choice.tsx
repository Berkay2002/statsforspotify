"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Words } from "@/components/ui/words";

export type Visibility = "public" | "followers" | "private";

// The toasts about failures. Never one fixed id: sonner lets a dismissal a moment ago take away the next toast with the same id
const told = new Set<string | number>();
const STILL = { public: "everyone who is signed in", followers: "your friends", private: "only you" } as const;

/** Saves at once, and prints an answer when it is saved. They are sent one after the other, so that the last one is the one that stays. */
export function PrivacyChoice({ labelledBy, saved }: { labelledBy: string; saved: Visibility }) {
  const [holds, setHolds] = useState(saved);
  const [awaited, setAwaited] = useState<Visibility | null>(null);
  const wanted = useRef(saved), stored = useRef(saved), queue = useRef(Promise.resolve());
  const router = useRouter();

  const choose = (value: Visibility) => {
    if (value === wanted.current) return;
    told.forEach((id) => toast.dismiss(id));
    told.clear();
    setAwaited(value);
    wanted.current = value;
    queue.current = queue.current.then(async () => {
      if (value !== wanted.current) return; // another choice has been made since
      const response = await fetch("/api/user/privacy", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stats_visibility: value }),
        keepalive: true, // also when the tab is closed right after
      }).catch(() => null);
      if (response?.ok) setHolds(stored.current = value);
      if (value !== wanted.current) return;
      setAwaited(null);
      if (response?.ok) return router.refresh(); // so that the way back does not show the old answer
      wanted.current = stored.current;
      // A toast, because the person may have left the page
      told.add(toast.error(`Not saved. Your lists are still seen by ${STILL[stored.current]}.`, {
        duration: Infinity,
        action: { label: "Try again", onClick: () => choose(value) },
        cancel: { label: "Close", onClick: () => {} },
        classNames: { toast: "flex-wrap", content: "basis-full", cancelButton: "cut" },
      }));
    });
  };

  return <Words labelledBy={labelledBy} value={holds} awaited={awaited} onChange={choose} answers={[["public", "Everyone"], ["followers", "Only friends"], ["private", "Only me"]]} />;
}
