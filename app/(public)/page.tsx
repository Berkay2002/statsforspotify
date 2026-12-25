import "./start.css";
import type { CSSProperties } from "react";
import { ExamplePicture } from "@/components/bands/example-picture";
import { CONNECT, PublicLayout } from "@/components/public-layout";
import { Notice } from "@/components/ui/notice";
import { signInMessage } from "@/lib/auth/messages";

/** --fit is how many letters' heights a line is wide, so that it fills the screen from margin to margin. */
const fit = (width: number) => ({ "--fit": width }) as CSSProperties;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const signInError = signInMessage((await searchParams).error);
  return (
    <PublicLayout>
      {signInError && <Notice>{signInError}</Notice>}
      <section className="reel">
        <div className="reel-stage">
          <div className="hero">
            <h1 className="hero-title" style={fit(11.05)}><span style={fit(4.55)}>Your number 1</span> <span style={fit(6.4)}>was once number 9</span></h1>
            <a href={CONNECT} className="band-button hero-button">Connect with Spotify</a>
          </div>
          <ExamplePicture />
        </div>
      </section>
      <p className="once">By connecting you agree to the <a href="/terms" className="text-link">Terms</a> and the <a href="/privacy" className="text-link">Privacy policy</a>. The artists shown here are made up.</p>
    </PublicLayout>
  );
}
