import { NextResponse } from "next/server";
import { authenticateUser, unauthorizedResponse, serverErrorResponse } from "@/lib/api/utils";
import { deleteSavedLists } from "@/lib/spotify/connection";

/** POST /api/user/delete-data - Delete the saved lists. Spotify stays connected, so collecting goes on: the page says so. */
export async function POST() {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }

    const { user, supabase } = authResult;

    const { error } = await deleteSavedLists(supabase, user.id);

    if (error) {
      console.error("Delete user data error:", error);
      return serverErrorResponse("Failed to delete data");
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete error:", error);
    return serverErrorResponse("Failed to delete data");
  }
}
