import Link from "next/link";
import { EmptyBands } from "@/components/ui/empty-bands";
import { APP_NAME } from "@/lib/constants";

/** An address that leads to nothing, inside the frame of the signed-in pages. */
export default function NotFound() {
  return (
    <div className="bleed">
      <h1 className="nobody-band">This page is not on any list</h1>
      <EmptyBands action={<Link href="/dashboard" className="band-button">Back to {APP_NAME}</Link>} />
    </div>
  );
}
