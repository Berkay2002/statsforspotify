"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { PastFileError, PER_REQUEST, pastLists, readPlays, type PastList } from "@/lib/stats/past";

const LATER = "Choose the file again later: it goes on where it stopped.";
const LONGEST_WAIT = 60; // seconds

/** Saves some of the lists, and waits when Spotify asks for a pause. */
async function send(lists: PastList[]): Promise<number> {
  for (;;) {
    const response = await fetch("/api/user/past", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lists }) }).catch(() => null);
    const body: { saved?: number; error?: string; retryAfterSeconds?: number } | null = await response?.json().catch(() => null) ?? null;
    if (response?.ok && typeof body?.saved === "number") return body.saved;
    if (response?.status === 401) throw new PastFileError("You are signed out. Reload the page and sign in again.");
    if (response?.status === 409) throw new PastFileError(body?.error);
    const wait = response?.status === 429 ? body?.retryAfterSeconds || 1 : Infinity;
    if (wait > LONGEST_WAIT) throw new PastFileError(`${response?.status === 429 ? "Spotify asks us to wait." : "It stopped before everything was saved."} ${LATER}`);
    await new Promise((done) => setTimeout(done, wait * 1000));
  }
}

/** Reads the person's listening history from Spotify's file, here on the device, and saves the top lists that it would have given. `children` takes them out again. */
export function PastLists({ children }: { children: ReactNode }) {
  const [state, setState] = useState<string | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const read = async (files: File[]) => {
    if (state || !files.length) return;
    setFault(null);
    setState("Reading the file");
    let saved = 0;
    try {
      const lists = pastLists(await readPlays(files));
      if (!lists.length) throw new PastFileError("The file holds less than four weeks, too little for a list.");
      for (let at = 0; at < lists.length; at += PER_REQUEST) {
        setState(`Adding ${lists[at].day.slice(0, 4)}`);
        saved += await send(lists.slice(at, at + PER_REQUEST));
      }
      toast(saved ? "Your earlier lists are here" : "These lists were here already");
    } catch (error) {
      if (!(error instanceof PastFileError)) console.error("Listening history:", error);
      setFault(error instanceof PastFileError ? error.message : "This file can’t be read. Choose the zip file from Spotify.");
    }
    setState(null);
    if (saved) router.refresh();
  };

  return (
    <>
      <div className="words">
        <button type="button" className="word word-act" aria-disabled={state !== null} onClick={() => { if (!state) input.current?.click(); }}>Add Spotify’s file</button>
        <a className="word word-act" href="https://www.spotify.com/account/privacy/" target="_blank" rel="noreferrer">Ask for it</a>
        {children}
        <input ref={input} type="file" accept=".zip,.json,application/zip,application/json" multiple hidden aria-label="Spotify’s file" onChange={(event) => { const files = [...event.target.files ?? []]; event.target.value = ""; void read(files); }} />
      </div>
      <p className="settings-line" role="status">
        {state ? `${state}. Keep this page open.` : "Ask Spotify for “Extended streaming history”. It can take 30 days. The file stays on your device: only your top lists from it are saved."}
      </p>
      {fault && <p role="alert" className="settings-fault">{fault}</p>}
    </>
  );
}
