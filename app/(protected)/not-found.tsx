import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { APP_NAME } from "@/lib/constants";

/** An address that leads to nothing, inside the frame of the signed-in pages. */
export default function NotFound() {
  return (
    <div className="bleed">
      <PageHeading title="This page is not on any list" />
      <Link href="/dashboard" className="band-button band-button-start mt-3">Back to {APP_NAME}</Link>
    </div>
  );
}
