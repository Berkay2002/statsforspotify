import type { CSSProperties } from "react";
import { PageHeading } from "@/components/page-heading";
import "@/components/friends/friends.css";

export default function Loading() {
  return (
    <div className="bleed" role="status" aria-label="Loading" aria-busy="true">
      <div className="friend-top"><PageHeading title="Friends" /><div className="friend-search" /></div>
      <div className="friend-rows"><div className="friend-row friend-all"><div><span className="friend-name" style={{ "--len": 10, "--half": 6 } as CSSProperties}>&nbsp;</span></div></div>{Array.from({ length: 4 }, (_, i) => <div key={i} className="friend-row" />)}</div>
    </div>
  );
}
