import "./sign-in-error.css";
import type { CSSProperties, ReactNode } from "react";
import { CONNECT } from "@/components/public-layout";
import { SIGN_IN_MESSAGES, signInMessage } from "@/lib/auth/messages";
import { widthOf } from "@/lib/stats/bands";

/** The start page's headline and button (`children`), or after a sign-in that did not work: why, and what to do. It brings its own button, so there is always one. */
export function SignInError({ code, children }: { code: unknown; children: ReactNode }) {
  const problem = signInMessage(code);
  if (!problem) return children;
  return (
    <section className="sign-in-error">
      <div role="alert">
        <h1 style={{ "--len": widthOf(problem.title) } as CSSProperties}>{problem.title}</h1>
        <p>{problem.text}{problem === SIGN_IN_MESSAGES.session_ended && <> Without it you still have <a href="/profile">your settings</a>.</>}</p>
      </div>
      <a href={CONNECT} className="band-button">Connect with Spotify</a>
    </section>
  );
}
