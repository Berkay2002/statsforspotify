"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteUntilDone } from "@/lib/api/delete-until-done";

export function DisconnectDialog() {
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDisconnect = async () => {
    setIsWorking(true);
    setError(null);
    try {
      await deleteUntilDone("/api/user/disconnect");
      // A full page load, so that nothing of the person's lists stays in memory.
      window.location.assign("/");
    } catch (caughtError) {
      setError(caughtError instanceof Error && caughtError.message ? caughtError.message : "Spotify could not be disconnected. Please try again.");
      setIsWorking(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Disconnect Spotify</Button>
      </AlertDialogTrigger>
      {/* What is under way cannot be cancelled, so the dialog stays until it is done. */}
      <AlertDialogContent onEscapeKeyDown={(event) => { if (isWorking) event.preventDefault(); }}>
        <AlertDialogHeader>
          <AlertDialogTitle>Disconnect Spotify?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes our key to your Spotify account and all your saved lists, and signs you out. Deleted lists
            cannot be brought back, because Spotify has no older ones. Your profile and your friends stay.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isWorking}>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={handleDisconnect} disabled={isWorking}>
            {isWorking ? "Disconnecting. A long history takes a minute." : "Disconnect and Delete"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
