import { NextResponse } from "next/server";
import { authenticateUser, handleAPIError, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";
import { deleteSavedLists, endSession, removeConnection } from "@/lib/spotify/connection";

/** POST /api/user/disconnect - Forget the Spotify key, then delete saved lists for a few seconds; call again until done. Signs out at the end */
export async function POST() {
  try {
    const authResult = await authenticateUser();
    if (!authResult) return unauthorizedResponse();
    const { user, supabase } = authResult;

    // First the key, so that nothing can be collected while the lists are being deleted.
    const connection = await removeConnection(supabase, user.id);
    if (connection.error) {
      console.error("[disconnect] Removing the connection failed:", connection.error.code);
      return serverErrorResponse("Spotify could not be disconnected. Nothing was deleted. Please try again.");
    }

    const lists = await deleteSavedLists(supabase, user.id);
    if (lists.error) {
      console.error("[disconnect] Deleting the saved lists failed:", lists.error.code);
      return serverErrorResponse("Spotify is disconnected, but your saved lists are not deleted yet. Please try again.");
    }

    if (lists.done) await endSession(supabase);
    return NextResponse.json({ done: lists.done });
  } catch (error) {
    return handleAPIError(error);
  }
}
