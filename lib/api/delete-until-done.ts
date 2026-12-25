/** For the browser. A long history takes longer to delete than one request may, so the route answers done: false until nothing is left. */
export async function deleteUntilDone(address: string): Promise<void> {
  for (;;) {
    const response = await fetch(address, { method: "POST" });
    const body: { done?: boolean; error?: string } | null = await response.json().catch(() => null);
    if (!response.ok || typeof body?.done !== "boolean") throw new Error(body?.error ?? "");
    if (body.done) return;
  }
}
