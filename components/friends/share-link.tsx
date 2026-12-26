"use client";

import { useState } from "react";

/** Sends the address of your page: with the phone's own sheet, or copied on a computer. What came of it stands beside the button, where it covers nothing. */
export function ShareLink({ path, name, main }: { path: string; name: string; main?: string }) {
  const [said, setSaid] = useState<{ copied: boolean; url: string }>();
  const share = async () => {
    const url = location.origin + path;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return void navigator.share({ title: name, url }).catch(() => {}); // closed again
    try {
      await navigator.clipboard.writeText(url);
      setSaid({ copied: true, url });
    } catch {
      setSaid({ copied: false, url });
    }
  };
  /** The browser won't copy, so here it is, chosen, to copy by hand. */
  const choose = (address: HTMLElement | null) => {
    if (!address) return;
    getSelection()?.selectAllChildren(address);
    address.scrollIntoView({ block: "nearest" });
  };
  return (
    <>
      <button type="button" className={main ?? "friend-word"} onClick={share}>Share your link</button>
      <p role="status" className="friend-said">{said && (said.copied ? "Link copied" : <span ref={choose} translate="no">{said.url}</span>)}</p>
    </>
  );
}
