import { NextResponse } from "next/server";
import { APP_NAME } from "@/lib/constants";
import { authenticateUser, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";
import type { Database, ArtistRanking, TrackRanking, AlbumRanking } from "@/lib/supabase/types";
import { APP_NAME } from "@/lib/constants";

type Snapshot = Database['public']['Tables']['snapshots']['Row'];

interface ExportData {
  exported_at: string;
  user_id: string;
  snapshots?: Snapshot[];
  artist_rankings?: ArtistRanking[];
  track_rankings?: TrackRanking[];
  album_rankings?: AlbumRanking[];
}

export async function GET(request: Request) {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }

    const { user, supabase } = authResult;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";

    // Use the database function to export user data
    const { data, error } = await supabase.rpc("export_user_data", {
      target_user_id: user.id,
    });

    if (error) {
      console.error("Export user data error:", error);
      return serverErrorResponse("Failed to export data");
    }

    if (!data || typeof data !== "object" || Array.isArray(data)) {
      console.error("Export user data returned unexpected shape:", typeof data);
      return serverErrorResponse("Failed to export data");
    }

    const exportData = data as unknown as ExportData;
    // Old lists can still hold these two. Spotify no longer gives them to us, so they are not passed on either.
    for (const row of [...exportData.artist_rankings ?? [], ...exportData.track_rankings ?? []]) {
      delete (row as Partial<ArtistRanking>).genres;
      delete (row as Partial<ArtistRanking>).popularity;
    }

    if (format === "csv") {
      // Convert to CSV format
      const csv = convertToCSV(exportData);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${APP_NAME}.csv"`,
        },
      });
    }

    // Return JSON
    return new NextResponse(JSON.stringify(exportData, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${APP_NAME}.json"`,
      },
    });
  } catch (error) {
    console.error("Export error:", error);
    return serverErrorResponse("Failed to export data");
  }
}

function convertToCSV(data: ExportData): string {
  const lines: string[] = [];

  // Add header info
  lines.push(`# ${APP_NAME}`);
  lines.push(`# Exported at: ${data.exported_at}`);
  lines.push(`# User ID: ${data.user_id}`);
  lines.push("");

  // Snapshots
  if (data.snapshots && data.snapshots.length > 0) {
    lines.push("## SNAPSHOTS");
    lines.push("id,user_id,time_range,created_at");
    data.snapshots.forEach((snapshot: Snapshot) => {
      lines.push(`${snapshot.id},${snapshot.user_id},${snapshot.time_range},${snapshot.created_at}`);
    });
    lines.push("");
  }

  // Artist Rankings
  if (data.artist_rankings && data.artist_rankings.length > 0) {
    lines.push("## ARTIST RANKINGS");
    lines.push("id,snapshot_id,artist_id,artist_name,rank,created_at");
    data.artist_rankings.forEach((artistRanking: ArtistRanking) => {
      lines.push(
        `${artistRanking.id},${artistRanking.snapshot_id},${artistRanking.artist_id},"${escapeCSV(artistRanking.artist_name)}",${artistRanking.rank},${artistRanking.created_at}`
      );
    });
    lines.push("");
  }

  // Track Rankings
  if (data.track_rankings && data.track_rankings.length > 0) {
    lines.push("## TRACK RANKINGS");
    lines.push("id,snapshot_id,track_id,track_name,artist_name,album_name,rank,duration_ms,created_at");
    data.track_rankings.forEach((trackRanking: TrackRanking) => {
      lines.push(
        `${trackRanking.id},${trackRanking.snapshot_id},${trackRanking.track_id},"${escapeCSV(trackRanking.track_name)}","${escapeCSV(trackRanking.artist_name)}","${escapeCSV(trackRanking.album_name)}",${trackRanking.rank},${trackRanking.duration_ms},${trackRanking.created_at}`
      );
    });
    lines.push("");
  }

  // Album Rankings
  if (data.album_rankings && data.album_rankings.length > 0) {
    lines.push("## ALBUM RANKINGS");
    lines.push("id,snapshot_id,album_id,album_name,artist_name,rank,track_count,created_at");
    data.album_rankings.forEach((albumRanking: AlbumRanking) => {
      lines.push(
        `${albumRanking.id},${albumRanking.snapshot_id},${albumRanking.album_id},"${escapeCSV(albumRanking.album_name)}","${escapeCSV(albumRanking.artist_name)}",${albumRanking.rank},${albumRanking.track_count},${albumRanking.created_at}`
      );
    });
  }

  return lines.join("\n");
}

function escapeCSV(value: string): string {
  if (!value) return "";
  return value.replace(/"/g, '""');
}
