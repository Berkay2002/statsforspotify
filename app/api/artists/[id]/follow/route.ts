import { NextResponse } from "next/server";
import { handleAPIError } from "@/lib/api/utils";
import { followsArtist, setFollowsArtist } from "@/lib/spotify/api";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    return NextResponse.json({ isFollowing: await followsArtist((await params).id) });
  } catch (error) {
    return handleAPIError(error);
  }
}

async function change({ params }: Context, follows: boolean) {
  try {
    await setFollowsArtist((await params).id, follows);
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleAPIError(error);
  }
}

export const PUT = (_request: Request, context: Context) => change(context, true);
export const DELETE = (_request: Request, context: Context) => change(context, false);
