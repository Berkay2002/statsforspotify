import type { Metadata } from "next";
import Link from "next/link";
import { PublicLayout } from "@/components/public-layout";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: `Not on any list, ${APP_NAME}` };

/** The way back is one address for all: the start page sends whoever is signed in on to the overview (proxy.ts). Asking here who it is would keep every public page from being ready made. */
export default function NotFound() {
  return (
    <PublicLayout>
      <div className="nobody-band"><h1>This page is not on any list</h1></div>
      <Link href="/" className="band-button band-button-start">Back to {APP_NAME}</Link>
    </PublicLayout>
  );
}
