"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

const FAILED = "That didn’t work, and nothing has changed. Try again in a moment.";

/** Sends one answer to app/api/friends/* and shows the page as it is after it. Busy until the new page is there. */
function useFriendAction(to: "follow" | "accept" | "reject" | "unfollow", friendUserId: string, onError: (message: string) => void) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const act = () => startTransition(async () => {
    const answer = await fetch(`/api/friends/${to}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ friendUserId }) }).catch(() => null);
    if (answer?.ok || answer?.status === 404) startTransition(() => router.refresh()); // 404: the request was taken back, so the page is out of date
    else onError(answer?.status === 401 ? "You are signed out. Sign in again to go on." : FAILED);
  });
  return { busy, act };
}

export function FriendAction({ to, userId, name, main, children }: { to: Parameters<typeof useFriendAction>[0]; userId: string; name: string; main?: boolean; children: string }) {
  const { busy, act } = useFriendAction(to, userId, toast.error);
  return <button type="button" className={main ? "button button-main" : "friend-word"} onClick={act} disabled={busy} aria-label={`${children}: ${name}`}>{children}</button>;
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
          <AlertDialogDescription>Lists that are only for friends close on both sides.</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="alert">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Keep</AlertDialogCancel>
          <Button variant="destructive" onClick={act} disabled={busy}>Unfriend</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
