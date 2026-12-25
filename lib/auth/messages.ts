// What the start page says after a sign-in that did not work. The address carries only the code: /?error=denied
export const SIGN_IN_MESSAGES = {
  denied: "You did not give access at Spotify, so nothing was connected. You can try again at any time.",
  not_invited: "Spotify did not let you in. This app is open to a few invited people for now. Ask whoever invited you to add your Spotify email address.",
  failed: "The sign-in did not work. Please try again.",
  session_ended: "Your connection to Spotify has ended. Connect again to continue.",
} as const;

export type SignInProblem = keyof typeof SIGN_IN_MESSAGES;

/** The sentence for a code from the address, or null for anything else: anybody can write an address. */
export function signInMessage(code: unknown): string | null {
  return typeof code === "string" && Object.hasOwn(SIGN_IN_MESSAGES, code) ? SIGN_IN_MESSAGES[code as SignInProblem] : null;
}

/** Which problem Supabase reports when it sends somebody back without a sign-in code. */
export function signInProblem(params: URLSearchParams): SignInProblem {
  if (params.get("error") === "access_denied") return "denied";
  // Supabase asks Spotify for the profile while it signs somebody in. Spotify refuses that for a person who is not on the
  // app's list, and this sentence of Supabase's is the only sign of it: there is no code of its own.
  if (/getting user profile from external provider/i.test(params.get("error_description") ?? "")) return "not_invited";
  return "failed";
}
