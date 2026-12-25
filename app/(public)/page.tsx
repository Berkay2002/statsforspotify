import "./start.css";
import { Cover } from "@/components/bands/cover";
import { ExamplePicture } from "@/components/bands/example-picture";
import { SinceView } from "@/components/bands/since-view";
import { CONNECT, PublicLayout } from "@/components/public-layout";
import { Notice } from "@/components/ui/notice";
import { signInMessage } from "@/lib/auth/messages";
import { OPEN_TO_EVERYONE } from "@/lib/constants";
import { exampleTimeline, exampleTracks } from "@/lib/example";
import { day } from "@/lib/stats/bands";
import { movementOf, movementParts } from "@/lib/stats/changes";

/** The same person's three lists on the last date. */
const periods = [
  { name: "4 weeks", text: "About the last 4 weeks", top: ["marta", "ferro", "juno"] },
  { name: "6 months", text: "About the last 6 months", top: ["ferro", "harbor", "marta"] },
  { name: "Year", text: "About the last year", top: ["harbor", "ferro", "paper"] },
].map(({ top, ...period }) => ({ ...period, top: top.map((id) => exampleTimeline.items.find((item) => item.id === id)!) }));

const facts = [
  { title: "It reads", text: "your top artists and songs, and your name, picture and email address. For the player and the follow button it also sees what is playing and which artists you follow." },
  { title: "It saves", text: "your lists once a day, every morning by itself, as long as you are connected." },
  { title: "It leaves alone", text: "your playlists and saved songs. It never posts anything, and changes something in Spotify only when you press follow or play." },
  { title: "Friends see", text: "your lists only when one of you has asked and the other has said yes. You can also open them to everyone, or to nobody." },
  { title: "You can", text: "take out your lists as a file, delete your saved lists, or delete the whole account." },
];

export default async function HomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const signInError = signInMessage(error);
  const today = day(new Date());

  return (
    <PublicLayout>
      {signInError && <Notice>{signInError}{error === "session_ended" && <> Your lists are kept. <a href="/profile" className="text-link inline-block py-3 -my-3">Settings</a></>}</Notice>}

      <section className="hero">
        <h1 className="hero-title">Your number&nbsp;1 was once number&nbsp;9</h1>
        <div className="hero-side">
          <p className="hero-text">Spotify only shows your top lists as they are now. Here every list is saved, day after day.</p>
          <a href={CONNECT} className="band-button band-button-start">Connect with Spotify</a>
          <p className="hero-terms">
            {!OPEN_TO_EVERYONE && <strong>By invitation for now. </strong>}Free. By connecting you agree to our <a href="/terms" className="text-link">Terms</a>. <a href="/privacy" className="text-link">Privacy policy</a>
          </p>
        </div>
      </section>

      <section className="reel" aria-labelledby="reel-title">
        <h2 id="reel-title" className="sr-only">An example: one list on five dates</h2>
        <ExamplePicture />
      </section>

      <section id="visit" className="part part-visit">
        <div>
          <h2 className="part-title">You open it, and see what moved</h2>
          <p className="part-text">Every visit is compared with your last one. Here are the made-up person&rsquo;s six top songs.</p>
        </div>
        <SinceView
          then="5 September" now="17 October" depth={6} followed={exampleTracks[0].id}
          items={exampleTracks.map((track) => {
            const movement = movementOf({ id: track.id, rank: track.rank, previous_rank: track.previousRank }, { compared: true });
            return { id: track.id, name: track.name, by: track.by, imageUrl: track.imageUrl, places: [track.previousRank ?? undefined, track.rank], move: movementParts(track.rank, track.previousRank, movement) };
          })}
        />
      </section>

      <section id="periods" className="part">
        <h2 className="part-title">Three periods, three different lists</h2>
        <p className="part-text">Up to 50 artists and 50 songs in each, in the order Spotify ranks them.</p>
        <div className="periods">
          {periods.map(({ name, text, top }) => (
            <section key={name} aria-label={text}>
              <h3 aria-hidden>{name}</h3>
              <ol>{top.map((item) => <li key={item.id}><Cover src={item.imageUrl} sizes="(min-width: 768px) 130px, 30vw" /><span>{item.name}</span></li>)}</ol>
            </section>
          ))}
        </div>
      </section>

      <section id="data" className="part">
        <h2 className="part-title">What it reads, and what it leaves alone</h2>
        <dl className="facts">{facts.map(({ title, text }) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>
      </section>

      <section className="part-last" aria-labelledby="start-title">
        <h2 id="start-title" className="part-title px-(--gutter)">Your first list is saved the moment you connect</h2>
        <p className="part-text px-(--gutter)">From the next day on, you see what moves.{!OPEN_TO_EVERYONE && " Signing in is by invitation for now."}</p>
        <a href={CONNECT} className="band-button first-band"><time>{today}</time><span>Connect with Spotify</span></a>
      </section>
    </PublicLayout>
  );
}
