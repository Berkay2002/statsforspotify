import { NewsHeading } from "@/components/page-heading";
import { TabsRoom } from "@/components/lists/period-tabs";

/** The overview before Spotify has answered: the ten lanes unprinted where they will stand, under the room of the tabs and of a headline of the usual length. */
export function OverviewLoading() {
  return (
    <div role="status" aria-label="Loading" aria-busy="true" className="bleed">
      <div className="invisible" aria-hidden><NewsHeading title={"Somebody is your new number\u00a01"} tabs={<><TabsRoom titles={["Artists", "Songs"]} /><TabsRoom /></>} /></div>
      <div className="loading-ten">{Array.from({ length: 10 }, (_, i) => <span key={i} />)}</div>
    </div>
  );
}
