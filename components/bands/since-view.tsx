import { BandPicture, type BandItem } from "./band-picture";

/** Last time at the left edge, now at the right. */
export function SinceView({ then, now, ...picture }: { then: string; now: string; items: BandItem[]; followed?: string; depth?: number; eager?: boolean }) {
  return <div className="since"><BandPicture {...picture} dates={[{ key: "then", label: then }, { key: "now", label: now }]} /></div>;
}
