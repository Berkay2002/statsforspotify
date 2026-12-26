import Link from "next/link";
import { EmptyBands } from "@/components/ui/empty-bands";

/** The band of every wrong address, and the search to go on with. */
export default function NobodyHere() {
  return (
    <div className="bleed">
      <h1 className="nobody-band">Nobody goes by that name</h1>
      <EmptyBands action={<Link href="/dashboard/friends" className="band-button">Find someone else</Link>} />
    </div>
  );
}
