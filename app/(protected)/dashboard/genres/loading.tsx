import { ListHeading, TabsRoom } from "@/components/lists/list-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { LoadingBands } from "@/components/ui/empty-bands";

export default function Loading() {
  return <div aria-busy="true" className="bleed list-page"><ListHeading title="Your genres"><TabsRoom /><SpotifyCredit /></ListHeading><LoadingBands /></div>;
}
