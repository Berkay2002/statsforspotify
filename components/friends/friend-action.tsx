"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

const FAILED = "That didn’t work, and nothing has changed. Try again in a moment.";

const DONE = { follow: "Asked", accept: "You are friends now", reject: "Declined", unfollow: "Done" };
type To = keyof typeof DONE;

/** What accepting means, said before it is done. */
export const OpensLists = () => <span className="friend-opens">Friends see all your saved lists</span>;

/** Where screen readers hear what a press has done. It has to stand on the page before that. */
export const Said = () => <p role="status" id="friend-said" className="sr-only" />;

/** Sends one answer to app/api/friends/* and shows the page as it is after it. Busy until the new page is there. */
function useFriendAction(to: To, friendUserId: string, onError: (message: string) => void) {
  const router = useRouter(), pressed = useRef(false);
  const [busy, startTransition] = useTransition();
  // The button is often gone from the new page. Then the keyboard goes on from the person it was about, or from the top.
  useEffect(() => () => {
    if (!pressed.current) return;
    setTimeout(() => {
      const next = document.querySelector<HTMLElement>(`[data-person="${friendUserId}"]`) ?? document.querySelector<HTMLElement>("main h1");
      if (document.activeElement !== document.body || !next) return;
      if (next.tabIndex < 0) next.tabIndex = -1;
      next.focus({ preventScroll: true });
      if (next.matches(":focus-visible")) next.scrollIntoView({ block: "nearest" });
    });
  }, [friendUserId]);
  const act = () => { if (!busy) startTransition(async () => {
    pressed.current = true;
    const answer = await fetch(`/api/friends/${to}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ friendUserId }) }).catch(() => null);
    const gone = answer?.status === 404; // the other one was faster, so the page is out of date
    if (!answer?.ok && !gone) return onError(answer?.status === 401 ? "You are signed out. Sign in again to go on." : FAILED);
    if (to === "accept") toast(gone ? "This request has been taken back" : DONE.accept); // its row is gone from the new page
    else document.getElementById("friend-said")!.textContent = DONE[to];
    startTransition(() => router.refresh());
  }); };
  return { busy, act };
}

/** `main` is how it looks where it is the one main action of the page. */
export function FriendAction({ to, userId, name, main, children }: { to: To; userId: string; name: string; main?: string; children: string }) {
  const { busy, act } = useFriendAction(to, userId, toast.error);
  return <button type="button" className={main ?? "friend-word"} onClick={act} aria-disabled={busy || undefined} aria-label={`${children}: ${name}`}>{children}</button>;
}

export function Unfriend({ userId, name }: { userId: string; name: string }) {
  const [error, setError] = useState<string | null>(null);
  const { busy, act } = useFriendAction("unfollow", userId, setError);
  return (
    <AlertDialog onOpenChange={() => setError(null)}>
      <AlertDialogTrigger asChild><button type="button" className="friend-word">Unfriend</button></AlertDialogTrigger>
      <AlertDialogContent onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Unfriend {name}?</AlertDialogTitle>
          <AlertDialogDescription>You will no longer see each other’s lists, unless they are open to everyone.</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="alert">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Keep</AlertDialogCancel>
          <Button variant="destructive" onClick={act} aria-disabled={busy || undefined}>Unfriend</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Inside the search: the words step back until the answer is here, as the tabs do. */
/** What is searched for. The same field stays when the answer comes, with the focus in it, and follows the address when nobody has typed since. */
export function SearchInput({ search, ...rest }: { search: string } & ComponentProps<"input">) {
  const field = useRef<HTMLInputElement>(null), before = useRef(search);
  useEffect(() => {
    if (field.current!.value.trim() === before.current) field.current!.value = search;
    before.current = search;
  }, [search]);
  return <input ref={field} type="search" name="q" defaultValue={search} {...rest} />;
}

export const SearchPending = () => (useFormStatus().pending ? <i data-waiting hidden /> : null);
