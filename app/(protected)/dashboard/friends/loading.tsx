import { PageHeading } from "@/components/page-heading";
import { NeedsJavaScript } from "@/components/ui/empty-bands";
import "@/components/friends/friends.css";

export default function Loading() {
  return (
    <><div className="bleed" role="status" aria-label="Loading" aria-busy="true">
      <div className="friend-top"><PageHeading title="Friends" /><div className="friend-search" /></div>
      <div className="friend-rows">{Array.from({ length: 4 }, (_, i) => <div key={i} className="friend-row" />)}</div>
    </div><NeedsJavaScript /></>
  );
}
