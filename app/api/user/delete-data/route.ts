import { NextResponse } from "next/server";
import { authenticateUser, unauthorizedResponse, serverErrorResponse } from "@/lib/api/utils";
import { deleteSavedLists } from "@/lib/spotify/connection";

/** POST /api/user/delete-data - Delete saved lists for a few seconds; call again until done. Spotify stays connected, so collecting goes on: the page says so. */
export async function POST() {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }

    const { user, supabase } = authResult;

    const { error, done } = await deleteSavedLists(supabase, user.id);

    if (error) {
      console.error("Delete user data error:", error.code);
      return serverErrorResponse("Failed to delete data");
    }

    return NextResponse.json({ done });
  } catch (error) {
    console.error("Delete error:", error);
    return serverErrorResponse("Failed to delete data");
  }
}
