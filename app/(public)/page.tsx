import type { CSSProperties } from "react";
import { BandPicture } from "@/components/bands/band-picture";
import { Cover } from "@/components/bands/cover";
import { Reel } from "@/components/bands/reel";
import { SinceView } from "@/components/bands/since-view";
import { CONNECT, PublicLayout } from "@/components/public-layout";
import { OPEN_TO_EVERYONE } from "@/lib/constants";
import { exampleTimeline, exampleTracks } from "@/lib/example";
import { day, lanes, lifeOf, storyOf } from "@/lib/stats/bands";
import { movementOf, movementParts } from "@/lib/stats/changes";

const dates = exampleTimeline.dates.map((iso, i) => ({
  key: iso.slice(0, 10),
  label: <><time dateTime={iso.slice(0, 10)}>{day(iso)}</time>{i === exampleTimeline.dates.length - 1 && <ExampleNote />}</>,
  story: storyOf(exampleTimeline, i),
}));

/** Mixed by hand: no neighbours share an ink on any of the eight dates, and what crosses mixes to a clean colour. */
const inks = new Map(Object.entries({ marta: 1, juno: 5, wren: 4, ferro: 2, harbor: 6, oda: 5, baptiste: 4, etta: 1, paper: 3, ana: 4, ines: 2, sixfold: 3, teo: 6 }));

/** The same person as above, the longest period first. Null is further down than the three places shown. */
const periods = {
  dates: ["About a\u00a0year", "About 6\u00a0months", "About 4\u00a0weeks"].map((label, i) => ({ key: `period-${i}`, label })),
  items: Object.entries({ ferro: [1, 2, null], harbor: [2, null, null], marta: [3, 1, 1], juno: [null, 3, 2], wren: [null, null, 3] }).map(([id, places]) => {
    const { name, imageUrl } = exampleTimeline.items.find((item) => item.id === id)!;
    return { id, name, imageUrl, places };
  }),
};

/** What happens to your data, drawn as what happens to the band: it comes in, it is cut once a day, it is never printed, two cross, a piece is taken out. */
const facts: { title: string; text: string; tall?: boolean; bands: [ink: number, path: string][] }[] = [
  { title: "It reads", bands: [[2, "M0 0H700V100H0Z"]], text: "your top artists and songs, and your name, picture and email address. For the player and the follow button it also sees what is playing and which artists you follow." },
  { title: "It saves", bands: [[1, `M0 0H430V100H0Z${Array.from({ length: 8 }, (_, i) => `M${444 + 70 * i} 0h56v100h-56Z`).join("")}`]], text: "your lists once a day, every morning by itself, as long as you are connected." },
  { title: "It leaves alone", bands: [[0, "M0 0H1000V100H0Z"]], text: "your playlists and saved songs. It never posts anything, and changes something in Spotify only when you press follow or play." },
  { title: "Friends see", tall: true, bands: [[3, "M0 0H460C640 0 640 104 820 104H1000V200H820C640 200 640 96 460 96H0Z"], [5, "M0 104H460C640 104 640 0 820 0H1000V96H820C640 96 640 200 460 200H0Z"]], text: "your lists only when one of you has asked and the other has said yes. You can also open them to everyone, or to nobody." },
  { title: "You can", bands: [[4, "M0 0H560V100H0ZM780 0H1000V100H780Z"], [4, "M600 34H740V134H600Z"]], text: "take out everything as a file, delete your saved lists, or delete the whole account." },
];

function ExampleNote() {
  return <span className="example-note">An example, with made-up artists</span>;
}

/** The scroll goes back in time: date 0 of the movement is the latest list. Each cover stands still from one change of places to the next. */
function StandingCovers() {
  const { items } = exampleTimeline, last = exampleTimeline.dates.length - 1, whole = 7.4;
  const at = (back: number) => (back <= 0 ? 0 : Math.min(100, ((back - 0.3) / whole) * 100));
  return lanes().map((lane, index) => {
    const names = Array.from({ length: last + 1 }, (_, back) => items.find((item) => item.ranks[last - back] === index + 1)!);
    return names.flatMap((item, back) => {
      if (back && names[back - 1] === item) return [];
      let until = back + 1;
      while (names[until] === item) until++;
      const end = until > last;
      const style = { "--top": lane.top, "--share": lane.height, animationRange: `contain ${at(back)}% contain ${end ? 100 : at(until)}%`, animationFillMode: back === 0 ? (end ? "both" : "backwards") : end ? "forwards" : "none" } as CSSProperties;
      return [<span key={`${index}-${back}`} className="reel-cover lane-picture" style={style}><Cover src={item.imageUrl} eager={back === 0} /></span>];
    });
  });
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ reauth?: string; error?: string }> }) {
  const { reauth, error } = await searchParams;
  const today = day(new Date());

  return (
    <PublicLayout>
      {(reauth || error) && (
        <div role="alert" className="mb-6">
          <svg viewBox="0 0 1000 60" preserveAspectRatio="none" className="broken-band" aria-hidden><path d="M0 0H560L520 0V60H0ZM600 0H1000V60H640V0Z" /></svg>
          <p className="max-w-2xl px-(--gutter) pt-4 text-xl leading-snug font-medium">
            {reauth ? "The connection to Spotify has ended. Connect again and everything goes on where it stopped." : "Spotify didn't let you in. Try once more. If it happens again, this app may not be open to your Spotify account yet."}
          </p>
        </div>
      )}

      <section className="hero">
        <h1 className="hero-title"><span>See who climbed, </span><span>who fell and </span><span>who came back</span></h1>
        <div className="hero-side">
          <p className="text-[1.0625rem] leading-snug md:text-xl">Spotify only shows your top lists as they are now. Here every list is saved, day after day.</p>
          <a href={CONNECT} className="band-button band-button-start mt-4 md:mt-6">Connect with Spotify</a>
          {!OPEN_TO_EVERYONE && <p className="mt-3 leading-snug font-medium text-balance">By invitation for now. The example is for everyone.</p>}
          <p className="mt-3 text-sm leading-snug text-muted-foreground">
            Free. It reads your top lists and saves them until you delete them. By connecting you agree to our <a href="/terms" className="text-link">Terms</a>. <a href="/privacy" className="text-link">Privacy policy</a>
          </p>
        </div>
      </section>

      <section className="reel" aria-labelledby="reel-title">
        <h2 id="reel-title" className="sr-only">An example: one list on eight dates</h2>
        <Reel label="Eight saved lists, from January to October" everyone="everyone" names={exampleTimeline.items.map(({ id, name }) => ({ id, name, story: lifeOf(exampleTimeline, id) }))} slots={<div className="reel-covers" aria-hidden><StandingCovers /></div>}>
          <BandPicture dates={dates} items={exampleTimeline.items.map(({ ranks, ...item }) => ({ ...item, places: ranks }))} inks={inks} eager />
        </Reel>
      </section>

      <section id="periods" className="part">
        <h2 className="part-title">Three periods, each with its own list</h2>
        <p className="part-text">Up to 50 artists and 50 songs in each, in the order Spotify ranks them.</p>
        <div className="band-stage periods"><BandPicture {...periods} depth={3} inks={inks} open /></div>
        <p className="periods-note">An example, with made-up artists</p>
      </section>

      <section id="visit" className="part part-visit">
        <div>
          <h2 className="part-title">You open it, and see what moved</h2>
          <p className="part-text">Every visit is compared with your last one. Here are the made-up person&rsquo;s six top songs.</p>
        </div>
        <SinceView
          then="5 September" now="17 October" depth={6}
          items={exampleTracks.map((track) => {
            const movement = movementOf({ id: track.id, rank: track.rank, previous_rank: track.previousRank }, { compared: true });
            return { id: track.id, name: track.name, by: track.by, imageUrl: track.imageUrl, places: [track.previousRank ?? undefined, track.rank], note: movementParts(track.rank, track.previousRank, movement) };
          })}
        />
      </section>

      <section id="data" className="part">
        <h2 className="part-title">What it reads, and what it leaves alone</h2>
        <dl className="facts">
          {facts.map(({ title, text, tall, bands }) => (
            <div key={title} className={tall ? "fact-tall" : undefined}>
              <dt className={bands[0][0] ? undefined : "fact-unprinted"}>
                <svg viewBox={`0 0 1000 ${tall ? 200 : 100}`} preserveAspectRatio="none" aria-hidden>{bands.map(([ink, path]) => <path key={path} className={ink ? `ink-${ink}` : undefined} d={path} />)}</svg>
                <span>{title}</span>
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="part-last" aria-labelledby="start-title">
        <h2 id="start-title" className="part-title px-(--gutter)">Your first list is saved the moment you connect</h2>
        <p className="part-text px-(--gutter)">From the next day on, you see what moves.{!OPEN_TO_EVERYONE && " Signing in is by invitation for now."}</p>
        <a href={CONNECT} className="band-button first-band"><time>{today}</time><span>Connect with Spotify</span></a>
      </section>
    </PublicLayout>
  );
}
