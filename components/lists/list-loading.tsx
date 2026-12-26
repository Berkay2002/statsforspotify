import "./lists.css";
import { PageHeading } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { TabsRoom } from "./period-tabs";

/** The page of a list before Spotify has answered: everything unprinted, in the place it will have. */
export function ListLoading({ title }: { title: string }) {
  return (
    <div role="status" aria-label="Loading" aria-busy="true" className="bleed list-page list-loading">
      <PageHeading title={title} tabs={<><TabsRoom /><SpotifyCredit /></>} />
      <div className="ones"><div className="ones-title">Your number ones</div><div className="ones-strip" /></div>
      <div className="places" aria-hidden>
        <div className="lead-place"><div className="lead unprinted"><span className="lead-picture"><span className="cover" /></span></div></div>
        <ul className="rank-rows">{Array.from({ length: 19 }, (_, i) => <li key={i} className="rank-row"><span className="cover" /></li>)}</ul>
      </div>
    </div>
  );
}
