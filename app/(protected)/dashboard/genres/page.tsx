import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { MoreRows } from "@/components/bands/rank-row";
import { GenreRow } from "@/components/lists/genre-row";
import { askSpotify, type ListParams } from "@/components/lists/list-page";
import { PeriodTabs } from "@/components/lists/period-tabs";
import { PageHeading } from "@/components/page-heading";
import { SpotifyCredit } from "@/components/spotify-logo";
import { EmptyBands } from "@/components/ui/empty-bands";
import { Notice } from "@/components/ui/notice";
import { APP_NAME } from "@/lib/constants";
import { getTopArtists } from "@/lib/spotify/api";
import { parseTimeRange } from "@/lib/spotify/time-range";
import { genresOf, withSavedGenres, type Genre } from "@/lib/stats/genres";

export const metadata: Metadata = { title: `Genres, ${APP_NAME}` };

const PATH = "/dashboard/genres";

export default async function GenresPage({ searchParams }: { searchParams: ListParams }) {
  const range = parseTimeRange((await searchParams).time_range, "short_term"), heading = <PageHeading title="Your genres" tabs={<><PeriodTabs path={PATH} range={range} /><SpotifyCredit /></>} />;
  const live = await askSpotify(getTopArtists(range));
  if ("problem" in live) return (
    <div className="bleed list-page">
      {heading}
      <Notice action={<a href={`${PATH}?time_range=${range}`} className="band-button band-button-start">Try again</a>}>{live.problem}</Notice>
    </div>
  );

  const artists = await withSavedGenres(live.answer), genres = genresOf(artists), first = genres[0];
  if (!artists.length) return (
    <div className="bleed list-page">
      {heading}
      <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Spotify has no top artists for you yet</EmptyBands>
    </div>
  );
  // Whatever the period, so there is none to choose
  if (!first) return (
    <div className="bleed list-page">
      <PageHeading title="Your genres" />
      <p className="page-line">Spotify does not send genres to this app. <Link href="/dashboard/artists" className="text-link">See your artists</Link></p>
    </div>
  );
  // Few genres are broad rows that fill the screen: the name beside its pictures, or above them where the pictures would be small
  const rows = genres.length, most = Math.max(...genres.map((genre) => genre.artists.length)), few = rows <= 12 && most < 4;
  const above = [...(rows <= 2 * most || most === 3 ? ["phone"] : []), ...(rows <= most ? ["tablet"] : [])].join(" ");
  const row = (genre: Genre) => <GenreRow key={genre.name} genre={genre} range={range} eager={genre === first} large={few} />;
  return (
    <div className="bleed list-page">
      {heading}
      <section aria-label="The list">
        <ol className="genre-rows" data-few={few ? above : undefined} style={{ "--rows": rows, "--artists": most } as CSSProperties}>{genres.slice(0, 12).map(row)}</ol>
        {genres.length > 12 && <MoreRows label={`Show ${genres.length - 12} more`}><ol className="genre-rows" start={13}>{genres.slice(12).map(row)}</ol></MoreRows>}
      </section>
    </div>
  );
}
