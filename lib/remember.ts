const refused = new Map<string, string>();

/** What this browser has kept under a name. A browser that keeps nothing remembers it for as long as the page is open. */
export function recall(key: string): string | null {
  try { return refused.get(key) ?? localStorage.getItem(key); } catch { return null; }
}
export function remember(key: string, value: string) {
  try { localStorage.setItem(key, value); refused.delete(key); } catch { refused.set(key, value); }
}
