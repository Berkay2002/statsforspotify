import { createClient } from "@/lib/supabase/server";
import { endSession } from "@/lib/spotify/connection";

export async function POST() {
  await endSession(await createClient());
  // 303 makes the browser open the start page with GET. A plain redirect() would send the form there once more.
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
