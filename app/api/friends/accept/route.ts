import { NextResponse } from "next/server";
import { authenticateUser, badRequestResponse, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";
import { isUuid } from "@/lib/stats/access";

/**
 * POST /api/friends/accept - Accept the friend request from friendUserId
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
    
    const { error: updateError, count } = await supabase
      .from("friendships")
      .update({ status: "accepted" }, { count: "exact" })
      .eq("friend_id", user.id) // Only the recipient can accept
      .eq("status", "pending")
      .eq("user_id", friendUserId);
    
    if (updateError) {
      console.error("[accept] Error accepting friend request:", updateError);
      return serverErrorResponse("Failed to accept friend request");
    }
    
    if (count === 0) {
      return NextResponse.json(
        { error: "No pending friend request found" },
        { status: 404 }
      );
    }
    
    return NextResponse.json({ 
      success: true,
      message: "Friend request accepted" 
    });
  } catch (error) {
    console.error("Error accepting friend request:", error);
    return serverErrorResponse("Failed to accept friend request");
  }
}
