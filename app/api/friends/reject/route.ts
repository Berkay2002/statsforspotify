import { NextResponse } from "next/server";
import { authenticateUser, badRequestResponse, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";
import { isUuid } from "@/lib/stats/access";

/**
 * POST /api/friends/reject - Reject (delete) a pending friend request
 */
export async function POST(request: Request) {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }
    
    const { user, supabase } = authResult;
    const { friendUserId } = await request.json();
    if (!isUuid(friendUserId)) return badRequestResponse("friendUserId must be a user id");
    
    const { error: deleteError } = await supabase
      .from("friendships")
      .delete()
      .eq("friend_id", user.id) // Only the recipient can reject incoming requests
      .eq("status", "pending")
      .eq("user_id", friendUserId);
    
    if (deleteError) {
      console.error("[reject] Error rejecting friend request:", deleteError);
      return serverErrorResponse("Failed to reject friend request");
    }
    
    return NextResponse.json({ 
      success: true,
      message: "Friend request rejected" 
    });
  } catch (error) {
    console.error("Error rejecting friend request:", error);
    return serverErrorResponse("Failed to reject friend request");
  }
}
