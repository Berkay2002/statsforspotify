import { NextRequest, NextResponse } from "next/server";
import { badRequestResponse, handleAPIError } from "@/lib/api/utils";
import { spotifyRequest } from "@/lib/spotify/api";
import { getAccessToken } from "@/lib/spotify/connection";
import { spotifyUriType } from "@/lib/spotify/ids";

type Context = { params: Promise<{ action: string }> };

const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };
const MAX_URIS = 100;

/**
 * GET token: the access key for Spotify's player script. With ?renew=1 a new one, after Spotify refused the last.
 * GET now: what plays on the account, on any device. An empty object when nothing does.
 */
export async function GET(request: NextRequest, { params }: Context) {
  try {
    switch ((await params).action) {
      case "token": {
        const rejected = request.nextUrl.searchParams.has("renew") ? await getAccessToken() : undefined;
        return NextResponse.json({ token: await getAccessToken(rejected) }, NO_STORE);
      }
      case "now": {
        const response = await spotifyRequest("/me/player?additional_types=track,episode");
        return NextResponse.json(response.status === 204 ? {} : await response.json(), NO_STORE);
      }
      default:
        return badRequestResponse("Unknown action");
    }
  } catch (error) {
    return handleAPIError(error);
  }
}

/** PUT play: starts songs (uris) or an album, artist or playlist (context_uri) on device_id. PUT transfer: moves the music to device_id. */
export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const body = await request.json().catch(() => null);
    const deviceId = body?.device_id;
    if (typeof deviceId !== "string" || !/^[\w-]{1,100}$/.test(deviceId)) return badRequestResponse("Invalid device_id");

    switch ((await params).action) {
      case "play": {
        const { uris, context_uri } = body;
        const songs = Array.isArray(uris) && uris.length > 0 && uris.length <= MAX_URIS
          && uris.every((uri) => ["track", "episode"].includes(spotifyUriType(uri) ?? ""));
        const context = ["album", "artist", "playlist"].includes(spotifyUriType(context_uri) ?? "");
        if (songs === context) return badRequestResponse("Send either uris or context_uri");
        await put(`/me/player/play?device_id=${deviceId}`, songs ? { uris } : { context_uri });
        break;
      }
      case "transfer":
        await put("/me/player", { device_ids: [deviceId], play: true });
        break;
      default:
        return badRequestResponse("Unknown action");
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleAPIError(error);
  }
}

function put(path: string, body: object) {
  return spotifyRequest(path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
