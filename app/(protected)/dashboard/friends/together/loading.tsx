import { NeedsJavaScript } from "@/components/ui/empty-bands";
import "@/components/friends/friends.css";

export default function Loading() {
  return <><div className="bleed all-waiting" role="status" aria-label="Loading" aria-busy="true">{Array.from({ length: 10 }, (_, i) => <span key={i} />)}</div><NeedsJavaScript /></>;
}
