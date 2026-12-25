"use client";

import { useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/constants";

type Format = "csv" | "json";

/** Every saved list as a file. `children` is what else can be done with the lists. */
export function ListsActions({ children }: { children: ReactNode }) {
  const [working, setWorking] = useState<Format | null>(null);
  const [failed, setFailed] = useState(false);

  const save = async (format: Format) => {
    if (working) return;
    setWorking(format);
    setFailed(false);
    try {
      const response = await fetch(`/api/user/export?format=${format}`);
      if (!response.ok) throw new Error(`The export answered ${response.status}`);
      const address = URL.createObjectURL(await response.blob());
      Object.assign(document.createElement("a"), { href: address, download: `${APP_NAME}.${format}` }).click();
      setTimeout(() => URL.revokeObjectURL(address), 60_000); // Safari still reads it after the click
    } catch (error) {
      console.error("Export:", error);
      setFailed(true);
    }
    setWorking(null);
  };

  return (
    <>
      <div className="words">
        {(["csv", "json"] as const).map((format) => <button key={format} type="button" className="word word-act" aria-busy={working === format} aria-disabled={working !== null} onClick={() => save(format)}>Download {format.toUpperCase()}</button>)}
        {children}
      </div>
      {failed && <p role="alert" className="settings-fault">The file could not be made. Reload the page and try again.</p>}
    </>
  );
}
