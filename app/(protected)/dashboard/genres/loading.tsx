import { TabsRoom } from "@/components/lists/period-tabs";
import { PageHeading } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { LoadingBands } from "@/components/ui/empty-bands";

export default function Loading() {
  return <div aria-busy="true" className="bleed list-page"><PageHeading title="Your genres" tabs={<><TabsRoom /><SpotifyCredit /></>} /><LoadingBands /></div>;
}
