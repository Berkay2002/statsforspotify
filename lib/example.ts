/**
 * The example on the start page. Every artist, song, record and picture here is made up, and the page must say so.
 * Eight saved lists of one invented person's top ten artists, oldest first.
 */
const artists = {
  marta: "Marta Vey", paper: "The Paper Lions", oda: "Oda Rask", ferro: "Ferro Norte", ines: "Ines Calloway", sixfold: "Sixfold", harbor: "Harbor & Holm",
  baptiste: "Baptiste Noir", etta: "Etta Longacre", wren: "Wren Abbott", teo: "Teo Marsh", juno: "Juno Halloran", ana: "Ana Tidewell",
} as const;
type Key = keyof typeof artists;

const saved: [date: string, topTen: string][] = [
  ["2026-01-10", "ferro paper harbor ines sixfold baptiste teo etta oda ana"],
  ["2026-02-14", "ferro harbor paper ines baptiste sixfold etta teo marta oda"],
  ["2026-03-21", "harbor ferro paper baptiste ines marta sixfold etta oda teo"],
  ["2026-05-02", "harbor ferro baptiste marta paper ines etta juno sixfold oda"],
  ["2026-06-13", "ferro marta harbor baptiste juno paper etta ines oda wren"],
  ["2026-07-25", "marta ferro juno harbor baptiste etta wren paper oda ines"],
  ["2026-09-05", "marta juno ferro wren harbor etta baptiste oda paper teo"],
  ["2026-10-17", "marta juno wren ferro harbor oda baptiste etta paper ana"],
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

/** The same person's songs on the last date. */
export const exampleTracks = [
  { id: "glass-teeth", name: "Glass Teeth", by: "Marta Vey", album: "Glass Appetite", imageUrl: "/example/glass-appetite.webp", rank: 1, previousRank: 4 },
  { id: "blanket-fort", name: "Blanket Fort", by: "Juno Halloran", album: "Phone Voice", imageUrl: "/example/phone-voice.webp", rank: 2, previousRank: 2 },
  { id: "field-notes", name: "Field Notes", by: "Wren Abbott", album: "Field Notes", imageUrl: "/example/field-notes.webp", rank: 3, previousRank: null },
  { id: "mapa-roto", name: "Mapa Roto", by: "Ferro Norte", album: "Costa Baja", imageUrl: "/example/costa-baja.webp", rank: 4, previousRank: 1 },
  { id: "gull", name: "Gull", by: "Harbor & Holm", album: "Ferry Songs", imageUrl: "/example/ferry-songs.webp", rank: 5, previousRank: 3 },
  { id: "snow-on-the-antenna", name: "Snow on the Antenna", by: "Oda Rask", album: "Vinterkart", imageUrl: "/example/vinterkart.webp", rank: 6, previousRank: 9 },
];
