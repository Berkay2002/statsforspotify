import "./start.css";
import type { CSSProperties } from "react";
import { Below } from "./below";
import { ExamplePicture } from "@/components/bands/example-picture";
import { CONNECT, PublicLayout } from "@/components/public-layout";
import { SignInError } from "@/components/sign-in-error";
import { exampleTimeline } from "@/lib/example";
import { halfOf, widthOf } from "@/lib/stats/bands";

const names = exampleTimeline.items.map(({ name }) => name);

/** --fit is how many letters' heights a line is wide, so that it fills the screen from margin to margin. */
const fit = (width: number) => ({ "--fit": width }) as CSSProperties;

export default async function HomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <PublicLayout start>
      <section className="first-screen" style={{ "--longest": Math.max(...names.map(widthOf)), "--longest-half": Math.max(...names.map(halfOf)) } as CSSProperties}>
        <SignInError code={(await searchParams).error}>
        <div className="hero">
          <h1 className="hero-title" style={fit(11.05)}><span style={fit(4.55)}>Your number 1</span> <span style={fit(6.4)}>was once number 9</span></h1>
          <a href={CONNECT} className="band-button hero-button">Connect with Spotify</a>
        </div>
        </SignInError>
        <ExamplePicture />
      </section>
      <Below />
      <p className="once">By connecting you agree to the <a href="/terms" className="text-link">Terms</a> and the <a href="/privacy" className="text-link">Privacy policy</a>. The artists shown here are made up.</p>
    </PublicLayout>
  );
}
