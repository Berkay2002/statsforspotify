const LASTS_MONTHS = 6; // Spotify ends every connection six months after the sign-in, however often the key is renewed
const WARN_AFTER_MONTHS = 5;

/** The same day some months later, or the last day of a month that is too short. */
function addMonths(date: Date, months: number): Date {
  const later = new Date(date);
  later.setUTCMonth(later.getUTCMonth() + months);
  if (later.getUTCDate() !== date.getUTCDate()) later.setUTCDate(0);
  return later;
}

/** When the connection ends, once that is less than about a month away. Null before that. `connectedAt` is spotify_connections.connected_at. */
export function reconnectBefore(connectedAt: string, now = new Date()): Date | null {
  const start = new Date(connectedAt);
  return now >= addMonths(start, WARN_AFTER_MONTHS) ? addMonths(start, LASTS_MONTHS) : null;
}
