import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

/** An address that leads to nothing, inside the frame of the signed-in pages. */
export default function NotFound() {
  return (
    <div className="bleed">
      <div className="nobody-band"><h1>This page is not on any list</h1></div>
      <Link href="/dashboard" className="band-button band-button-start">Back to {APP_NAME}</Link>
    </div>
  );
}
