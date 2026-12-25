import { NextRequest, NextResponse } from "next/server";
import { badRequestResponse, handleAPIError } from "@/lib/api/utils";
import { spotifyRequest } from "@/lib/spotify/api";
import { spotifyUriType } from "@/lib/spotify/ids";
import { toPlayback, type ApiPlayback } from "@/lib/spotify/player-state";

type Context = { params: Promise<{ action: string }> };

/** GET now: what the person's own Spotify does, and where a song can start. */
export async function GET(_request: NextRequest, { params }: Context) {
  try {
    if ((await params).action !== "now") return badRequestResponse("Unknown action");
    const response = await spotifyRequest("/me/player?additional_types=track,episode");
    const now: ApiPlayback | null = response.status === 204 ? null : await response.json();
    // The list of devices is a second request, and only needed when none is in use. A speaker that was paused long ago is still named here, but not active.
    const devices = now?.device?.id && now.device.is_active ? [now.device] : (await (await spotifyRequest("/me/player/devices")).json()).devices ?? [];
    return NextResponse.json(toPlayback(now, devices), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleAPIError(error);
  }
}

const isWithin = (value: unknown, most: number): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= most;

/**
 * PUT changes what the person's own Spotify does, on the device in use. Nothing ever sounds from our page.
 * play goes on after a pause, or starts `uri` (a song, album or artist) on `device`. pause, next and previous need nothing,
 * seek a `position` in milliseconds and volume a `percent`.
 */
export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const { uri, device, position, percent } = (await request.json().catch(() => null)) ?? {};
    const { action } = await params;
    switch (action) {
      case "play": {
        if (uri === undefined) {
          await spotifyRequest("/me/player/play", { method: "PUT" });
          break;
        }
        const type = spotifyUriType(uri);
        if (type !== "track" && type !== "album" && type !== "artist") return badRequestResponse("Invalid uri");
        if (typeof device !== "string" || !/^[\w-]{1,100}$/.test(device)) return badRequestResponse("Invalid device");
        await spotifyRequest(`/me/player/play?device_id=${device}`, {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(type === "track" ? { uris: [uri] } : { context_uri: uri }),
        });
        break;
      }
      case "pause":
        await spotifyRequest("/me/player/pause", { method: "PUT" });
        break;
      case "next":
      case "previous":
        await spotifyRequest(`/me/player/${action}`, { method: "POST" });
        break;
      case "seek":
        if (!isWithin(position, 86_400_000)) return badRequestResponse("Invalid position");
        await spotifyRequest(`/me/player/seek?position_ms=${position}`, { method: "PUT" });
        break;
      case "volume":
        if (!isWithin(percent, 100)) return badRequestResponse("Invalid percent");
        await spotifyRequest(`/me/player/volume?volume_percent=${percent}`, { method: "PUT" });
        break;
      default:
        return badRequestResponse("Unknown action");
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return handleAPIError(error);
  }
}
