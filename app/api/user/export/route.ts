import { NextResponse } from "next/server";
import { APP_NAME } from "@/lib/constants";
import { COLUMNS, exportParts, type Kind, type Row } from "@/lib/api/export";
import { authenticateUser, serverErrorResponse, unauthorizedResponse } from "@/lib/api/utils";

const PAGE = 1000; // the most rows one answer of the database holds
const LISTS_PER_QUESTION = 15; // of 50 places each
const QUESTIONS_AT_ONCE = 3;

type Answer = PromiseLike<{ data: unknown; error: unknown }>;
/** Pages of at most a thousand rows, until one is not full. */
async function* pages(ask: (from: number, to: number) => Answer): AsyncGenerator<Row[]> {
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await ask(from, from + PAGE - 1);
    if (error) throw error;
    yield data as Row[];
    if ((data as Row[]).length < PAGE) return;
  }
}
const all = async (some: AsyncIterable<Row[]>) => { const rows: Row[] = []; for await (const page of some) rows.push(...page); return rows; };

/** Everything we have saved for the person who asks, read a few lists at a time while the file is already on its way. */
export async function GET(request: Request) {
  try {
    const authResult = await authenticateUser();
    if (!authResult) {
      return unauthorizedResponse();
    }

    const { user, supabase } = authResult;
    const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";

    // Friends' lists are in sight too, so the lists are asked for by owner. Places are only asked for of these lists.
    const snapshots = await all(pages((from, to) => supabase.from("snapshots").select(COLUMNS.snapshots).eq("user_id", user.id).order("created_at").order("id").range(from, to)));
    const ids = snapshots.map(({ id }) => id as string);
    const placesOf = (kind: Exclude<Kind, "snapshots">, lists: string[]) => all(pages((from, to) => supabase.from(kind as "artist_rankings")
      .select(COLUMNS[kind] as "*").in("snapshot_id", lists).order("created_at").order("snapshot_id").order("rank").order("id").range(from, to)));
    const rows = async function* (kind: Kind): AsyncGenerator<Row[], void> {
      if (kind === "snapshots") return void (yield snapshots);
      for (let at = 0; at < ids.length; at += LISTS_PER_QUESTION * QUESTIONS_AT_ONCE)
        yield* await Promise.all(Array.from({ length: QUESTIONS_AT_ONCE }, (_, n) => ids.slice(at + n * LISTS_PER_QUESTION, at + (n + 1) * LISTS_PER_QUESTION)).filter((lists) => lists.length).map((lists) => placesOf(kind, lists)));
    };

    const parts = exportParts(format, { user_id: user.id, exported_at: new Date().toISOString().replace("Z", "+00:00") }, rows), encoder = new TextEncoder();
    const file = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await parts.next();
          if (done) controller.close(); else controller.enqueue(encoder.encode(value));
        } catch (error) {
          // The connection breaks off, so that a browser throws away what it has instead of keeping half a file
          console.error("Export broke off:", error);
          controller.error(error);
        }
      },
      async cancel() { await parts.return(undefined); },
    });
    return new NextResponse(file, {
      headers: {
        "Content-Type": format === "csv" ? "text/csv" : "application/json",
        "Content-Disposition": `attachment; filename="${APP_NAME}.${format}"`,
      },
    });
  } catch (error) {
    console.error("Export error:", error);
    return serverErrorResponse("Failed to export data");
  }
}
