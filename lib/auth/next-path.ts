/** Where to go after sign-in: only a path on this site, never another address. */
export function safeNextPath(next: string | null): string {
  return next && /^\/(?!\/)[^\\]*$/.test(next) ? next : "/dashboard";
}

const CHOICE = "(?:type=(?:artist|track)|time_range=(?:short|medium|long)_term|day=\\d{4}-\\d\\d-\\d\\d)";
const FRIEND_PAGE = new RegExp(`^/dashboard/friends/[^/?#\\\\]+/\\d+(?:\\?${CHOICE}(?:&${CHOICE})*)?$`);

/** The address of one friend's page, with a list, period and day or without. Nothing else is remembered while somebody signs in. */
export const isFriendPage = (path: string) => FRIEND_PAGE.test(path);
