/** For the browser. A long history takes longer to delete than one request may, so the route answers done: false until nothing is left. The message of what it throws can be shown, and is empty when there was no answer. */
export async function deleteUntilDone(address: string): Promise<void> {
  for (;;) {
    const response = await fetch(address, { method: "POST" }).catch(() => null);
    const body: { done?: boolean; error?: string } | null = await response?.json().catch(() => null) ?? null;
    if (response?.status === 401) throw new Error("You are signed out. Reload the page and sign in again.");
    if (!response?.ok || typeof body?.done !== "boolean") throw new Error(body?.error ?? "");
    if (body.done) return;
  }
}
