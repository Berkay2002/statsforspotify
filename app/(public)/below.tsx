import "./below.css";
import { BandShapes, inkOf } from "@/components/bands/band-picture";
import { Cover } from "@/components/bands/cover";
import { exampleFriend, exampleTimeline } from "@/lib/example";
import { lanes } from "@/lib/stats/bands";

const yours = exampleTimeline.items.map(({ ranks, ...item }) => ({ ...item, rank: ranks.at(-1) ?? Infinity })).sort((a, b) => a.rank - b.rank).slice(0, 7);
const inks = new Map([["marta", 1], ["ferro", 2], ["juno", 3], ["harbor", 4]]); // as on the first screen
const ink = (id: string) => (inks.has(id) ? `ink-${inks.get(id)}` : "unprinted");

/** The start page below its first screen: the same list as rows, and beside a friend's. Only app/(public)/page.tsx uses this file and below.css. */
export function Below() {
  return <><YourArtists /><Friends /></>;
}

function YourArtists() {
  const [first, ...rest] = yours;
  return (
    <section id="artists" className="yours" aria-labelledby="yours-title">
      <div className="yours-grid">
        <Cover src={first.imageUrl} sizes="50vw" />
        <h2 id="yours-title" className="below-title">Your artists</h2>
        <ol role="list">
          <li className={`yours-first ${ink(first.id)}`}><span className="yours-rank">1</span><span dir="auto" translate="no">{first.name}</span></li>
          {rest.map(({ id, name, imageUrl, rank }) => (
            <li key={id} className={`yours-row ${ink(id)}`}><Cover src={imageUrl} sizes="100px" /><span className="yours-rank">{rank}</span><span dir="auto" translate="no">{name}</span></li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const six = yours.slice(0, 6).map((item) => ({ ...item, places: [item.rank, exampleFriend.topSix.indexOf(item.id) + 1] })), rows = lanes(6);

// Whoever is higher on your own list lies on top
function Friends() {
  return (
    <section id="friends" className="versus" aria-labelledby="versus-title">
      <h2 id="versus-title" className="below-title">Compare with friends</h2>
      <div className="versus-picture">
        <div className="versus-bands"><BandShapes inks={inkOf(six.toReversed(), inks)} dates={2} laneOf={({ places }) => places.map((rank) => rows[rank! - 1])} widths={[5.6, 9, 10.6]} lane={rows[0].height} /></div>
        {["You", exampleFriend.name].map((who, side) => (
          <div key={who} className="versus-side">
            <h3 id={`versus-${side}`}>{who}</h3>
            <ol role="list" aria-labelledby={`versus-${side}`}>
              {six.toSorted((a, b) => a.places[side] - b.places[side]).map(({ id, name, places }) => (
                <li key={id} className={ink(id)}><span>{places[side]}</span><span dir="auto" translate="no">{name}</span></li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}
