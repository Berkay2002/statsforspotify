import "./lists.css";

/** The page of a list before Spotify has answered: everything unprinted, in the place it will have. `strip` is for the number ones. */
export function ListLoading({ strip }: { strip?: boolean }) {
  return (
    <div role="status" aria-label="Loading" aria-busy="true" className="bleed list-loading">
      <div className="list-loading-heading" />
      {strip && <div className="ones"><div className="ones-title">Your number ones</div><div className="ones-strip" /><div className="ones-months" /></div>}
      <div className="places" aria-hidden>
        <div className="lead-place"><div className="lead unprinted"><span className="lead-picture"><span className="cover" /></span></div></div>
        <ul className="rank-rows">{Array.from({ length: 19 }, (_, i) => <li key={i} className="rank-row"><span className="cover" /></li>)}</ul>
      </div>
    </div>
  );
}
