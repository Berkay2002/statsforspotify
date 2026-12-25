"use client";

import { toast } from "sonner";

/** Sends the address of your page: with the phone's own sheet, or copied on a computer. */
export function ShareLink({ path, name }: { path: string; name: string }) {
  const share = async () => {
    const url = location.origin + path;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return void navigator.share({ title: name, url }).catch(() => {}); // closed again
    try {
      await navigator.clipboard.writeText(url);
      toast("Link copied");
    } catch {
      toast(url, { duration: Infinity }); // the browser won't copy, so here it is to copy by hand
    }
  };
  return <button type="button" className="friend-word" onClick={share}>Share your link</button>;
}
