import "./settings.css";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeading } from "@/components/page-heading";
import { CONNECT } from "@/components/public-layout";
import { APP_NAME } from "@/lib/constants";
import { getCurrentUser } from "@/lib/spotify/api";
import { reconnectBefore } from "@/lib/spotify/connection-end";
import { SpotifyAPIError } from "@/lib/spotify/errors";
import { day } from "@/lib/stats/bands";
import { isPast } from "@/lib/stats/past";
import { everyPage } from "@/lib/stats/timeline";
import { createClient } from "@/lib/supabase/server";
import { DeleteDialog } from "./delete-dialog";
import { DeviceSettings } from "./device-settings";
import { ListsActions } from "./lists-actions";
import { PastLists } from "./past-lists";
import { PrivacyChoice, type Visibility } from "./privacy-choice";
import { Setting } from "./setting";

export const metadata: Metadata = { title: `Settings, ${APP_NAME}` };

// Our own data says whether Spotify is connected. Whether it also answers is asked while the page already stands.
const spotifyProblem = () => getCurrentUser().then(() => null, (error: unknown) => (error instanceof SpotifyAPIError ? error.problem : "other"));

async function SpotifyState({ well }: { well: string }) {
  const problem = await spotifyProblem();
  return problem === "reconnect" ? "Spotify has ended the connection" : problem ? "Spotify is not answering" : well;
}
const reconnect = <a className="word word-main" href={CONNECT}>Connect again</a>;
const ReconnectLink = async () => (await spotifyProblem()) === "reconnect" && reconnect;

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const [{ data: profile }, { data: connection, error: connectionError }, saved] = await Promise.all([
    supabase.from("user_profiles").select("display_name, discriminator, stats_visibility").eq("user_id", user.id).maybeSingle(),
    supabase.from("spotify_connections").select("connected_at, status").eq("user_id", user.id).maybeSingle(),
    // Every saved day has one list of each period, so one period counts the days
    everyPage((from, to) => supabase.from("snapshots").select("created_at").eq("user_id", user.id).eq("time_range", "short_term").order("created_at").order("id").range(from, to)).catch(() => null),
  ]);
  const ended = !connectionError && connection?.status !== "connected";
  const ends = connection && !ended ? reconnectBefore(connection.connected_at) : null;
  const well = ends ? `Spotify is connected until ${day(ends)}` : "Spotify is connected";
  const days = saved?.length, past = saved?.filter(({ created_at }) => isPast(created_at)) ?? [];
  const counted = days && `${days.toLocaleString("en-GB")} ${days === 1 ? "day" : "days"}`;

  // Comes first when it has ended, because nothing is saved until it is connected again. The key lets it move with the focus in it.
  const spotify = (
    <Setting key="spotify" id="spotify" title={ended ? (connection ? "Spotify has ended the connection" : "Spotify is not connected") : <Suspense fallback={well}><SpotifyState well={well} /></Suspense>}>
      <div className="words">
        {ended || ends ? reconnect : <Suspense fallback={null}><ReconnectLink /></Suspense>}
        {(connection || connectionError) && (
          <DeleteDialog opener="Disconnect" title="Disconnect Spotify?" action="Disconnect and delete" address="/api/user/disconnect" done="Spotify is disconnected" signsOut="All your saved lists and our key to your Spotify account are deleted.">
            This deletes all your saved lists and our key to your Spotify account, for good, and signs you out. Your profile and friends here stay.
          </DeleteDialog>
        )}
      </div>
    </Setting>
  );

  return (
    <div className="settings bleed">
      <PageHeading title="Settings" />

      <div className="settings-list">
        {ended && spotify}
        <Setting id="who" title="Who sees your lists">
          {profile
            ? <PrivacyChoice labelledBy="who" saved={profile.stats_visibility as Visibility} />
            : <p role="alert" className="settings-fault">Your choice could not be read. Reload the page to try again.</p>}
          <p className="settings-line">This holds for older lists too.</p>
        </Setting>
        <DeviceSettings />
        {days === 0 ? (
          <Setting id="lists" title="No lists saved yet"><div className="words"><Link className="word word-act" href="/dashboard">Save today&rsquo;s</Link></div></Setting>
        ) : (
          <Setting id="lists" title={counted ? `${counted} saved` : "Your lists"}>
            <ListsActions>
              <DeleteDialog opener="Delete lists" title={counted ? `Delete the lists of ${counted}?` : "Delete all saved lists?"} action="Delete all lists" address="/api/user/delete-data" done="Your saved lists are deleted">
                They cannot be brought back.{!ended && " Spotify stays connected: new lists are saved the next morning, or when you open the overview."}
              </DeleteDialog>
            </ListsActions>
          </Setting>
        )}
        {!ended && (
          <Setting id="past" title={past.length ? `Your lists begin in ${new Date(past[0].created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}` : "Your years before this"}>
            <PastLists>
              {past.length > 0 && (
                <DeleteDialog opener="Take them out" title="Take out the lists from your file?" action="Take them out" address="/api/user/delete-past" done="The lists from your file are gone">
                  The lists that were saved here day by day stay.
                </DeleteDialog>
              )}
            </PastLists>
          </Setting>
        )}
        {!ended && spotify}
        <Setting id="account" title={profile ? <span dir="auto">{profile.display_name} #{profile.discriminator}</span> : "Your account"}>
          <div className="words">
            <form action="/auth/signout" method="post" className="contents"><button type="submit" className="word word-act">Sign out</button></form>
            <DeleteDialog opener="Delete account" title="Delete your account?" action="Delete my account" address="/api/user/delete-account" done="Your account is deleted" signsOut="Everything we had saved about you is gone.">
              This deletes your saved lists, your profile, your friends here and our key to your Spotify account, for good.
            </DeleteDialog>
          </div>
        </Setting>
        <Setting id="about" title="About">
          <div className="words">
            <Link className="word word-act" href="/privacy">Privacy</Link>
            <Link className="word word-act" href="/terms">Terms</Link>
            <a className="word word-act" href="https://github.com/Berkay2002/statsforspotify">Source code</a>
          </div>
        </Setting>
      </div>
      <p className="settings-end">{APP_NAME} is not affiliated with, endorsed by or sponsored by Spotify AB.</p>
    </div>
  );
}
