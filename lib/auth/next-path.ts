/** Where to go after sign-in: only a path on this site, never another address. */
export function safeNextPath(next: string | null): string {
  return next && /^\/(?!\/)[^\\]*$/.test(next) ? next : "/dashboard";
}
