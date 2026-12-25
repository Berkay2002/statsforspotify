import { NextResponse } from "next/server";
import { authenticateUser, unauthorizedResponse, serverErrorResponse } from "@/lib/api/utils";
import { deleteSavedLists, endSession, removeConnection } from "@/lib/spotify/connection";

const NOT_YET = "Your account is not deleted yet. Try again: it goes on where it stopped.";

/** POST /api/user/delete-account - Delete saved lists for a few seconds; call again until done. The account goes last. */
export async function POST() {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }

    const { user, supabase } = authResult;

    // First the key, so that nothing can be collected while the lists are being deleted. The lists go before the account,
    // because deleting a long history in one command takes longer than the database allows.
    const connection = await removeConnection(supabase, user.id);
    const lists = connection.error ? { ...connection, done: false } : await deleteSavedLists(supabase, user.id);
    if (lists.error) {
      console.error("Delete user data error:", lists.error.code);
      return serverErrorResponse(NOT_YET);
    }
    if (!lists.done) return NextResponse.json({ done: false });

    // Delete the user profile record
    const { error: profileError } = await supabase
      .from("user_profiles")
      .delete()
      .eq("user_id", user.id);

    if (profileError) {
      console.error("Delete user profile error:", profileError);
    }

    // Use the Supabase Management API to delete the user account
    // This requires calling a database function with security definer
    // that will handle the auth.users deletion
    const { error: deleteError } = await supabase.rpc("delete_user_account", {
      target_user_id: user.id,
    });

    if (deleteError) {
      console.error("Delete user account error:", deleteError);
      return serverErrorResponse(NOT_YET);
    }

    // Sign out the user
    await endSession(supabase);

    return NextResponse.json({ done: true });
  } catch (error) {
    console.error("Delete account error:", error);
    return serverErrorResponse(NOT_YET);
  }
}
