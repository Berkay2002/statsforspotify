import { PageHeading } from "@/components/page-heading";
import "@/components/friends/friends.css";

export default function Loading() {
  return (
    <div className="bleed" role="status" aria-label="Loading" aria-busy="true">
      <PageHeading title="Friends" />
      <div className="friend-search" />
      <div className="friend-rows">{Array.from({ length: 5 }, (_, i) => <div key={i} className="friend-row"><i /></div>)}</div>
    </div>
  );
}
