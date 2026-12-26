import type { ReactNode } from "react";
import { CONNECT } from "@/components/public-layout";
import { PublicMessage } from "@/components/public-message";
import { SIGN_IN_MESSAGES, signInMessage } from "@/lib/auth/messages";

/** The start page's headline and button (`children`), or after a sign-in that did not work: why, and what to do. It brings its own button, so there is always one. */
export function SignInError({ code, children }: { code: unknown; children: ReactNode }) {
  const problem = signInMessage(code);
  if (!problem) return children;
  return (
    <PublicMessage alert title={problem.title} action={<a href={CONNECT} className="band-button hero-button">Connect with Spotify</a>}>
      {problem.text}{problem === SIGN_IN_MESSAGES.session_ended && <> You can still open <a href="/profile">your settings</a>.</>}
    </PublicMessage>
  );
}
