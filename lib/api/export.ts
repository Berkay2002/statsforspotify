import { APP_NAME } from "@/lib/constants";

export type Row = Record<string, unknown>;
/** What the file holds of each kind, in the order that both files name it. Old lists can still hold genres and popularity: Spotify no longer gives them to us, so they are not passed on either. */
export const COLUMNS = {
  snapshots: "id,user_id,created_at,time_range",
  artist_rankings: "id,rank,user_id,artist_id,created_at,artist_name,snapshot_id,previous_rank,artist_image_url",
  track_rankings: "id,rank,user_id,album_id,track_id,artist_id,album_name,created_at,track_name,artist_name,duration_ms,snapshot_id,previous_rank,track_image_url",
  album_rankings: "id,rank,user_id,album_id,artist_id,album_name,created_at,artist_name,snapshot_id,track_count,release_date,total_tracks,previous_rank,album_image_url",
} as const;
export type Kind = keyof typeof COLUMNS;

const CSV = {
  snapshots: ["SNAPSHOTS", "id,user_id,time_range,created_at"],
  artist_rankings: ["ARTIST RANKINGS", "id,snapshot_id,artist_id,artist_name,rank,created_at"],
  track_rankings: ["TRACK RANKINGS", "id,snapshot_id,track_id,track_name,artist_name,album_name,rank,duration_ms,created_at"],
  album_rankings: ["ALBUM RANKINGS", "id,snapshot_id,album_id,album_name,artist_name,rank,track_count,created_at"],
} as const;
const cell = (column: string, value: unknown) => (column.endsWith("_name") ? `"${String(value ?? "").replaceAll('"', '""')}"` : String(value));

/** The file piece by piece, so that no length is too long. What `rows` throws goes through: then the file has no end, and must never be passed on as a whole one. */
export async function* exportParts(format: "json" | "csv", about: { user_id: string; exported_at: string }, rows: (kind: Kind) => AsyncIterable<Row[]>): AsyncGenerator<string> {
  if (format === "csv") {
    yield `# ${APP_NAME}\n# Exported at: ${about.exported_at}\n# User ID: ${about.user_id}\n`;
    for (const kind of ["snapshots", "artist_rankings", "track_rankings", "album_rankings"] as const) {
      const [title, header] = CSV[kind], columns = header.split(",");
      let any = false;
      for await (const some of rows(kind)) {
        if (!some.length) continue;
        yield (any ? "" : `\n## ${title}\n${header}`) + some.map((row) => `\n${columns.map((column) => cell(column, row[column])).join(",")}`).join("");
        any = true;
      }
      if (any && kind !== "album_rankings") yield "\n";
    }
    return;
  }
  const list = async function* (kind: Kind) {
    let any = false;
    yield `,\n  "${kind}": [`;
    for await (const some of rows(kind)) {
      if (!some.length) continue;
      yield (any ? "," : "") + some.map((row) => `\n    ${JSON.stringify(row, null, 2).replaceAll("\n", "\n    ")}`).join(",");
      any = true;
    }
    yield any ? "\n  ]" : "]";
  };
  yield `{\n  "user_id": ${JSON.stringify(about.user_id)}`;
  yield* list("snapshots");
  yield `,\n  "exported_at": ${JSON.stringify(about.exported_at)}`;
  for (const kind of ["album_rankings", "track_rankings", "artist_rankings"] as const) yield* list(kind);
  yield "\n}";
}
