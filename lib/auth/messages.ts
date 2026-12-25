// What the start page says after a sign-in that did not work. The address carries only the code: /?error=denied
export const SIGN_IN_MESSAGES = {
  denied: { title: "You said no at Spotify", text: "Nothing was connected. You can try again at any time." },
  not_invited: { title: "Sign-in is by invitation", text: "This Spotify account is not invited yet. Ask whoever told you about the app to add its email address, then connect again." },
  failed: { title: "The sign-in did not work", text: "Please try again." },
  session_ended: { title: "Your connection has ended", text: "Your lists are kept. Connect Spotify again to go on." },
} as const;

export type SignInProblem = keyof typeof SIGN_IN_MESSAGES;

/** What to say for a code from the address, or null for anything else: anybody can write an address. */
export function signInMessage(code: unknown): (typeof SIGN_IN_MESSAGES)[SignInProblem] | null {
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
