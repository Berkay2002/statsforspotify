import assert from "node:assert/strict";
import test from "node:test";
import type { RankedArtist } from "@/lib/spotify/types";
import { genresOf } from "./genres";

test("genres come with their artists, the largest first and ties by the highest artist", () => {
  const artist = (rank: number, ...genres: string[]) => ({ id: `${rank}`, name: `Artist ${rank}`, rank, genres }) as RankedArtist;
  const genres = genresOf([artist(1, "folk"), artist(2, "shoegaze", "shoegaze"), artist(3, "dub", "folk"), artist(4)]);
  assert.deepEqual(genres.map(({ name, artists }) => [name, ...artists.map(({ rank }) => rank)]), [["folk", 1, 3], ["shoegaze", 2], ["dub", 3]]);
  assert.deepEqual(genresOf([artist(1)]), []);
});
