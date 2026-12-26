"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { deleteUntilDone } from "@/lib/api/delete-until-done";

const WORD = "DELETE";
const takeFocus = (element: HTMLElement | null) => element?.focus();

interface DeleteDialogProps {
  /** The words on the page. */
  opener: string;
  title: string;
  /** What goes, and what stays. */
  children: ReactNode;
  action: string;
  address: "/api/user/delete-data" | "/api/user/delete-past" | "/api/user/disconnect" | "/api/user/delete-account";
  done: string;
  /** What `done` means for the person when it also signs them out. The sheet then stays, because the page behind it is over. */
  signsOut?: string;
}

/** Asks for a word, so that no slip of the finger can do it, deletes, and says what happened. What is under way cannot be cancelled, so the sheet stays until it is done. Until then its field and buttons ignore presses but are never `disabled`: that would throw the focus out of the sheet. */
export function DeleteDialog({ opener, title, children, action, address, done, signsOut }: DeleteDialogProps) {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [state, setState] = useState<"asking" | "working" | "failed" | "gone">("asking");
  const [reason, setReason] = useState("");
  const trigger = useRef<HTMLButtonElement>(null), heading = useRef<HTMLElement>(null);
  const router = useRouter();
  const working = state === "working", over = working || state === "gone";

  const headingOfRow = () => trigger.current?.closest("section")?.querySelector("h2") ?? null;
  const change = (next: boolean) => {
    if (over) return;
    toast.dismiss(); // it would lie over the sheet
    if (state === "failed") router.refresh(); // some of it is gone, and the page still says otherwise
    heading.current = state === "failed" ? headingOfRow() : null; // the button may be gone too
    setOpen(next);
    setWord("");
    setState("asking");
  };

  const run = async () => {
    setState("working");
    try {
      await deleteUntilDone(address);
    } catch (error) {
      setReason(error instanceof Error ? error.message : "");
      return setState("failed");
    }
    if (signsOut) return setState("gone");
    heading.current = headingOfRow(); // the button goes away with what it deleted
    setOpen(false);
    setWord("");
    setState("asking");
    toast(done);
    router.refresh();
  };

  return (
    <AlertDialog open={open} onOpenChange={change}>
      <AlertDialogTrigger asChild><button ref={trigger} type="button" className="word word-act">{opener}</button></AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={(event) => { if (heading.current) { event.preventDefault(); heading.current.focus(); } }}>
        {state === "gone" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{done}</AlertDialogTitle>
              <AlertDialogDescription role="status">{signsOut}</AlertDialogDescription>
            </AlertDialogHeader>
            {/* A full page load, so that nothing of the person's lists stays in memory. */}
            {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
            <AlertDialogFooter><Button autoFocus onClick={() => window.location.assign("/")}>To the start page</Button></AlertDialogFooter>
          </>
        ) : (
          <form className="contents" onSubmit={(event) => { event.preventDefault(); if (!working) void run(); }}>
            <AlertDialogHeader>
              <AlertDialogTitle>{title}</AlertDialogTitle>
              <AlertDialogDescription>{children}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="settings-word">
              <Field label={`Type ${WORD} to confirm`}>
                <Input value={word} onChange={(event) => setWord(event.target.value)} readOnly={working} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
              </Field>
            </div>
            {working && <p role="status">Keep this page open. It can take a minute.</p>}
            {state === "failed" && <p ref={takeFocus} tabIndex={-1} role="alert" className="settings-fault">{reason || "It stopped before everything was deleted. Check your connection and try again: it goes on where it stopped."}</p>}
            <AlertDialogFooter>
              <AlertDialogCancel type="button" aria-disabled={working}>Cancel</AlertDialogCancel>
              <Button type="submit" variant="destructive" aria-disabled={working} disabled={word.trim().toUpperCase() !== WORD}>{working ? "Deleting" : action}</Button>
            </AlertDialogFooter>
          </form>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
