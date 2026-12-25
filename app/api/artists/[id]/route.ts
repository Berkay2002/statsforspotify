import { NextRequest, NextResponse } from "next/server";
import { getArtistDetails } from "@/lib/spotify/api";
import { handleAPIError } from "@/lib/api/utils";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const artist = await getArtistDetails(id);

    return NextResponse.json({
      id: artist.id,
      name: artist.name,
      imageUrl: artist.images[0]?.url ?? null,
      genres: artist.genres ?? [],
    });
  } catch (error) {
    return handleAPIError(error);
  }
}
