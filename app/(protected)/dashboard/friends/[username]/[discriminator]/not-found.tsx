import Link from "next/link";
import "@/components/friends/friends.css";

/** A band that stops halfway, and the search to go on with. */
export default function NobodyHere() {
  return (
    <div className="bleed">
      <div className="lost friend-nobody">
        <h1>Nobody goes by that name</h1>
      </div>
      <Link href="/dashboard/friends" className="band-button band-button-start">Find someone else</Link>
    </div>
  );
}
