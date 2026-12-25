import "./start.css";
import type { CSSProperties } from "react";
import { Cover } from "@/components/bands/cover";
import { ExamplePicture } from "@/components/bands/example-picture";
import { CONNECT, PublicLayout } from "@/components/public-layout";
import { Notice } from "@/components/ui/notice";
import { signInMessage } from "@/lib/auth/messages";
import { OPEN_TO_EVERYONE } from "@/lib/constants";
import { exampleFirsts } from "@/lib/example";

/** The one main action and what connecting means, together at the top and once more at the end. */
const Connect = () => (
  <>
    <a href={CONNECT} className="band-button hero-button">Connect with Spotify</a>
    <p className="hero-terms">{!OPEN_TO_EVERYONE && "By invitation for now. "}By connecting you agree to the <a href="/terms" className="text-link">Terms</a>. <a href="/privacy" className="text-link">Privacy policy</a></p>
  </>
);

export default async function HomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const signInError = signInMessage((await searchParams).error);
  return (
    <PublicLayout>
      {signInError && <Notice>{signInError}</Notice>}

      <section className="reel">
        <div className="reel-stage">
          <div className="hero">
            <h1 className="hero-title" style={{ "--fit": 11.05 } as CSSProperties}><span style={{ "--fit": 4.55 } as CSSProperties}>Your number 1</span> <span style={{ "--fit": 6.4 } as CSSProperties}>was once number 9</span></h1>
            <Connect />
          </div>
          <ExamplePicture />
        </div>
      </section>

      <section id="periods" className="part">
        <h2 className="part-title">Three periods, three number ones</h2>
        <ul className="firsts">
          {exampleFirsts.map(({ period, id, name, imageUrl }) => <li key={id}><Cover src={imageUrl} sizes="(min-width: 768px) 34vw, 46vw" /><span><b>{period}</b> {name}</span></li>)}
        </ul>
      </section>

      <section id="data" className="part">
        <h2 className="sr-only">What it reads and saves</h2>
        <p className="promise">It reads your top artists and songs, your name, picture and email address. For the player and the follow button, also what is playing and who you follow.</p>
        <p className="promise">It saves your lists once a day. It never posts.</p>
        <p className="promise">Take everything with you as a file, or delete it all.</p>
        <Connect />
      </section>
    </PublicLayout>
  );
}
