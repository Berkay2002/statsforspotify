import Link from "next/link";
import "@/components/friends/friends.css";

/** The band of every wrong address, and the search to go on with. */
export default function NobodyHere() {
  return (
    <div className="bleed">
      <div className="nobody-band"><h1>Nobody goes by that name</h1></div>
      <Link href="/dashboard/friends" className="band-button band-button-start">Find someone else</Link>
    </div>
  );
}
