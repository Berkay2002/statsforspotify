/** Where to go after sign-in: only a path on this site, never another address. */
export function safeNextPath(next: string | null): string {
  return next && /^\/(?!\/)[^\\]*$/.test(next) ? next : "/dashboard";
}

/** The address of one friend's page, the only one that is remembered while somebody signs in. */
export const isFriendPage = (path: string) => /^\/dashboard\/friends\/[^/?#\\]+\/\d+$/.test(path);
