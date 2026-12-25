import type { Metadata } from "next";
import Link from "next/link";
import { MoreRows } from "@/components/bands/rank-row";
import { GenreRow } from "@/components/lists/genre-row";
import { askSpotify, PeriodTabs, type ListParams } from "@/components/lists/list-page";
import { PageHeading } from "@/components/page-heading";
import { EmptyBands } from "@/components/ui/empty-bands";
import { Notice } from "@/components/ui/notice";
import { APP_NAME } from "@/lib/constants";
import { getTopArtists } from "@/lib/spotify/api";
import { parseTimeRange } from "@/lib/spotify/time-range";
import { genresOf, type Genre } from "@/lib/stats/genres";

export const metadata: Metadata = { title: `Genres, ${APP_NAME}` };

const PATH = "/dashboard/genres";

export default async function GenresPage({ searchParams }: { searchParams: ListParams }) {
  const range = parseTimeRange((await searchParams).time_range, "short_term"), tabs = <PeriodTabs path={PATH} range={range} />;
  const live = await askSpotify(getTopArtists(range));
  if ("problem" in live) return (
    <div className="bleed">
      <PageHeading title="Your genres are missing" tabs={tabs} />
      <Notice action={<a href={`${PATH}?time_range=${range}`} className="band-button band-button-start">Try again</a>}>{live.problem}</Notice>
    </div>
  );

  const artists = live.answer, genres = genresOf(artists), first = genres[0];
  if (!artists.length) return (
    <div className="bleed">
      <PageHeading title="Spotify has no top artists for you yet" tabs={tabs} />
      <EmptyBands action={<a href="https://open.spotify.com" target="_blank" rel="noreferrer" className="band-button">Open Spotify</a>}>Your genres go here</EmptyBands>
    </div>
  );
  // Spotify leaves genres out for an app on its Personal tier, whatever the period
  if (!first) return (
    <div className="bleed">
      <PageHeading title="Spotify sends no genres to this app" />
      <EmptyBands action={<Link href="/dashboard/artists" className="band-button">See your artists</Link>} />
    </div>
  );
  const count = first.artists.length, row = (genre: Genre) => <GenreRow key={genre.name} genre={genre} range={range} eager={genre === first} />;
  return (
    <div className="bleed">
      <PageHeading title={`${count} of your top ${artists.length} artists ${count === 1 ? "makes" : "make"} ${first.name}`} tabs={tabs} />
      <section aria-label="The list">
        <ol className="genre-rows">{genres.slice(0, 12).map(row)}</ol>
        {genres.length > 12 && <MoreRows label={`Show ${genres.length - 12} more`}><ol className="genre-rows" start={13}>{genres.slice(12).map(row)}</ol></MoreRows>}
      </section>
    </div>
  );
}
