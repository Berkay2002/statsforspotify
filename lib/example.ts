/**
 * The example on the start page. Every artist and picture here is made up, and the page must say so.
 * Five saved lists of one invented person's top ten artists, oldest first.
 */
const artists = {
  marta: "Marta Vey", paper: "The Paper Lions", oda: "Oda Rask", ferro: "Ferro Norte", ines: "Ines Calloway", sixfold: "Sixfold", harbor: "Harbor & Holm",
  baptiste: "Baptiste Noir", etta: "Etta Longacre", wren: "Wren Abbott", teo: "Teo Marsh", juno: "Juno Halloran",
} as const;
type Key = keyof typeof artists;

const saved: [date: string, topTen: string][] = [
  ["2026-02-14", "juno ferro ines harbor paper sixfold baptiste etta marta oda"],
  ["2026-05-02", "harbor ines juno ferro paper marta baptiste etta sixfold oda"],
  ["2026-07-04", "ferro juno harbor marta paper ines baptiste etta sixfold oda"],
  ["2026-09-05", "harbor marta ferro juno paper ines baptiste etta oda teo"],
  ["2026-10-17", "marta ferro juno harbor paper ines baptiste wren etta oda"],
];

/** The same shape as `Timeline` in lib/stats/timeline.ts, so one component can draw both. */
export const exampleTimeline = {
  dates: saved.map(([date]) => `${date}T12:00:00.000Z`),
  items: (Object.keys(artists) as Key[]).map((key) => ({
    id: key,
    name: artists[key],
    imageUrl: `/example/${key}.webp`,
    ranks: saved.map(([, topTen]) => { const place = topTen.split(" ").indexOf(key); return place < 0 ? null : place + 1; }),
  })),
};

/** Who is number 1 on the same person's three lists on the last date. */
export const exampleFirsts = [{ period: "4 weeks", id: "marta" }, { period: "6 months", id: "ferro" }, { period: "Year", id: "harbor" }]
  .map(({ period, id }) => ({ period, ...exampleTimeline.items.find((item) => item.id === id)! }));
