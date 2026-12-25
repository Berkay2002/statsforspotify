import { SpotifyCredit } from "@/components/spotify-logo";

/** The heading of the pages that have not been rebuilt on PageHeading yet. */
export function PageTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="min-w-0">
      <h1 className="font-poster text-4xl leading-none md:text-6xl">{title}</h1>
      {description && <p className="mt-2 text-muted-foreground">{description}</p>}
      <SpotifyCredit />
    </div>
  );
}
