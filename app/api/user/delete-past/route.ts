import { NextResponse } from "next/server";
import { authenticateUser, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";
import { deletePastLists } from "@/lib/spotify/connection";

const STOPPED = "The lists from your file are not all deleted. Try again: it goes on where it stopped.";

/** POST /api/user/delete-past - Delete the lists that came from the person's own file, for a few seconds; call again until done. */
export async function POST() {
  try {
    const authResult = await authenticateUser();
    if (!authResult) return unauthorizedResponse();
    const { error, done } = await deletePastLists(authResult.supabase, authResult.user.id);
    if (!error) return NextResponse.json({ done });
    console.error("[Past] Deleting failed:", error.code);
  } catch (error) {
    console.error("[Past] Deleting failed:", error);
  }
  return serverErrorResponse(STOPPED);
}
