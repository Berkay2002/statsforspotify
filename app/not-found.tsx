import type { Metadata } from "next";
import Link from "next/link";
import { EmptyBands } from "@/components/ui/empty-bands";
import { PublicLayout } from "@/components/public-layout";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: `Not on any list, ${APP_NAME}` };

/** The way back is one address for all: the start page sends whoever is signed in on to the overview (proxy.ts). Asking here who it is would keep every public page from being ready made. */
export default function NotFound() {
  return (
    <PublicLayout home={false}>
      <h1 className="nobody-band">This page is not on any list</h1>
      <EmptyBands action={<Link href="/" className="band-button">Back to {APP_NAME}</Link>} />
    </PublicLayout>
  );
}
