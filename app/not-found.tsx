import type { Metadata } from "next";
import { PublicLayout } from "@/components/public-layout";

export const metadata: Metadata = { title: "Not on the list" };

/** A band that stops halfway. */
export default function NotFound() {
  return (
    <PublicLayout showBackButton>
      <div className="lost">
        <h1>404</h1>
        <div><p>This page is not on any list. It may have moved, or the address has a letter wrong.</p></div>
      </div>
      <a href="/dashboard" className="band-button band-button-start">Go to your overview</a>
    </PublicLayout>
  );
}
