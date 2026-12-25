import { NextResponse } from "next/server";
import { authenticateUser, badRequestResponse, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";

export async function PATCH(request: Request) {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }
    
    const { user, supabase } = authResult;
    const { stats_visibility } = await request.json();
    
    if (!stats_visibility || !["public", "followers", "private"].includes(stats_visibility)) {
      return badRequestResponse("Invalid stats_visibility value");
    }
    
    // Update user profile
    const { data: updated, error } = await supabase
      .from("user_profiles")
      .update({ stats_visibility, updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .select("user_id");
    
    if (error) throw error;
    // A row that the database's rules keep out of reach is left as it was, without an error.
    if (updated.length === 0) {
      console.error("[privacy] No profile row was changed");
      return serverErrorResponse("Your privacy setting was not changed. Please try again later.");
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating privacy settings:", error);
    return serverErrorResponse("Failed to update privacy settings");
  }
}
