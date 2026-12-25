import { ListHeading } from "@/components/lists/list-heading";
import { LoadingBands } from "@/components/ui/empty-bands";

export default function Loading() {
  return <div className="bleed list-page"><ListHeading title="Your genres"><div className="tabs" /></ListHeading><LoadingBands /></div>;
}
