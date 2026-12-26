import type { CSSProperties } from "react";
import "@/components/friends/friends.css";

export default function Loading() {
  return <div className="bleed two-time two-waiting" style={{ "--depth": 10 } as CSSProperties} role="status" aria-label="Loading" aria-busy="true">{Array.from({ length: 10 }, (_, i) => <span key={i}><i /><i /></span>)}</div>;
}
