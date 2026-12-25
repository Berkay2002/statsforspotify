import type { ReactNode } from "react";
import { BandPicture, type BandItem } from "./band-picture";

/** Last time at the left edge, now at the right. */
export function SinceView({ then, now, credit, ...picture }: { then: string; now: string; credit?: ReactNode; items: BandItem[]; depth?: number; eager?: boolean; inks?: Map<string, number>; news?: string }) {
  return (
    <div className="band-stage since-view-stage">
      <div className="since-view">
        <BandPicture open movedOnly covers="last" {...picture} dates={[{ key: "then", label: then }, { key: "now", label: now }]} />
      </div>
      {credit}
    </div>
  );
}
