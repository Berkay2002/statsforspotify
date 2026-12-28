# Upstage

Saves a person's Spotify top lists every day and shows who climbed, who fell and who came back. Next.js (App Router), React, Tailwind, Supabase (Postgres with row level security), bun. An independent project, not affiliated with Spotify.

## Run it

Always against the stand-in: made-up accounts, artists and history on your own computer. It needs Docker. Never run the app with a real `.env.local` to try something out: that reads and changes real people's data.

```bash
scripts/stand-in/run.sh up                               # database, sign-in and a fake Spotify
SPOTIFY_CLIENT_ID=stand-in-id SPOTIFY_CLIENT_SECRET=stand-in-secret scripts/stand-in/run.sh with bunx next dev -p 3100
node scripts/stand-in/shoot.mjs --base http://localhost:3100 --as maja --out /tmp/shots --check /dashboard
node scripts/stand-in/shoot.mjs --base http://localhost:3100 --out /tmp/shots --check /        # without --as: the start page sends whoever is signed in to the overview
scripts/stand-in/run.sh down
```

`flows.mjs` goes through everything that changes and deletes data, on a copy of the stand-in for itself and a production build: how is at the top of `scripts/stand-in/flows.mjs`.

`press.mjs` presses every band of the top ten on the start page and the overview, at ten sizes, and measures the name that is followed: `STAND_IN_PORT=4610 node scripts/stand-in/press.mjs --base http://localhost:3100`. Run it after every change to the bands, also with `--zoom 200`.

`STAND_IN=2` in front of `run.sh` starts a separate copy; then also set `STAND_IN_PORT=4620` for `shoot.mjs`. Accounts: maja (a year of lists, some days missing), daily (a list every day for almost a year, as whoever comes often has), first (first visit), empty, long (over a year), worst (long names, no pictures), expired, down (Spotify does not answer).

Before you hand in: `bun run typecheck`, `bun run lint`, `bun run test`, a production build against the stand-in, `shoot.mjs --check` and `press.mjs` without faults, and the flows. Look at every page you changed at 320, 390, 768, 1440 and 1920 px, in both themes, with `--zoom 200`, `--reduced`, `--nojs` and `--engine webkit`.

## Do not edit

- `lib/supabase/database.ts` and `supabase/schema/schema.sql`: written by a daily job from the database.
- The rest of `supabase/`, and `scripts/ranking-storage/`: they run on real data. Change them only when that is the task.

## The design: bands

Every artist is a band of printed ink through time at the height of its rank. It crosses the others when it climbs, goes on unprinted while it is off the list, and ends today with its cover.

1. Ink means moved or followed, and on the strip of number ones who was there the longest, each with its name. All else is unprinted (`--surface`): what stood still, a first visit.
2. At most four inks in a view, for the largest moves. Bands are solid: nothing mixes where they cross. `chooseInks` does it.
3. One full band drawing per page. Only the overview has a second one, of the artist that is followed.
4. All bands are as broad, and broad enough for the rank, the name and one line. The followed one is twice as broad, and broader still when it has not moved (not on the start page). The crossings are the big shape of the screen: never thin stripes. A steep bend keeps at least half of its breadth on a phone and 70 % on a computer (`bendOf`), and slants as far as the room beside the figures lets it: never an upright pillar. The start page's picture has the slope and the breadth of the one the owner chose. So tell `BandShapes` how wide a date is. The pictures change their layout at widths in rem, not px, so that large text gets the narrower one.
5. A band means rank over time. None behind headings, none for decoration, and no small bends or bars as signs. Movement below the top ten is a word and a figure ("Up 3", "Down 1", "New", "Back") in the condensed type, as large as belongs to the name, and nothing where nothing moved.
6. Bands run to the edge of the screen, and none is chopped off by the edge of its picture: it runs from a real row to a real row, below the ten if need be (`rowsOf`), or is cut straight on its own row. The more that has moved, the less is drawn: on a phone, and wherever `restless` says more than `RESTLESS`, today's ten are quiet whole lanes, and at most three bands come from their old rank over them (`calm`). One that another going the same way would hide makes room for the next. On a computer every lane that moved without a band says "Up 18" after the name, in the quiet colour; on a phone none does. Everything is square: no cards, pills, rounded ends, boxed numbers or shadows.
7. Time runs forwards, left to right and with the scroll, and ends today.
8. Covers are whole, square and still. In a band they fill its height, out to the edge of the screen, and lead to the same page in the app as the name. Only the Spotify logo, once above the picture, and Play lead to Spotify. No name under one, nothing see-through over one.
9. The followed band lies on top, uncut. Unprinted bands that cross keep an edge. Following someone is pressing their band, a real button; there is no select for it. Its name is never smaller than the others, never breaks a word, and gets its room before its cover does: one rule in `bands.css` (`.lane-broad`), to which a layout only gives its measures. The other names grow with their lane, and number 11 and on is never larger than they are (`.page-part .rank-row`).
10. A title is a name and one fact, and stands alone. Under it only what the law, Spotify or safety needs, or why something went wrong. Never say in words what the drawing beside it shows, and at most one fact under a name.
11. Nothing pins, but for number one beside the rows of its list on a computer; nothing moves by itself, and nothing fades into another drawing: bands are solid in every frame.
12. Few words, large things. A page with little on it lets its rows grow until they fill the screen.
13. On a phone the top bar keeps its width and stays solid. The floating bar is filled, stays clear of the bottom edge, and hides its labels while the page scrolls.
14. Controls are words in the condensed type on a thick line, never filled grey boxes. The line under the chosen tab has the colour of the text. Only the main action is filled. An action stands in one place per page: "Connect with Spotify" once, under the start page's headline.

**The accent (`--accent`) is only for** the one main action in a view, the marker of the page you are on, and our mark. Not for errors (`--destructive`), links, or anything else.

**Light and dark** follow the device until a person chooses. Every colour is written once, as `light-dark(day, night)`, and every page is finished in both.

**Text** is plain, short English without em dashes. Spotify sends ranks, not play counts: never write "most played" or show hours. Periods are "About 4 weeks", "About 6 months" and "About a year", on tabs "4 weeks", "6 months" and "Year". The app's name comes from `lib/constants.ts`.

## The parts

Use these before you make anything new, and server components and CSS before JavaScript. A Tailwind class on a part wins over its own look.

| Part | Where |
|---|---|
| Colours, type, spacing | `app/globals.css` |
| Look of the frame, headings, buttons, fields, sheets, states | `app/parts.css` |
| Top list from one date to the next | `BandPicture` in `components/bands/band-picture.tsx`; give every item its real rank on both dates, also below ten, `null` when it is gone and `undefined` when nothing is known; with `onFollow` a press on a band follows it, and the next press opens its page (`href`); it draws calmly by itself, and `WholePicture` never does |
| The overview's top ten and the history of the followed one | `TopTen` in `components/dashboard/top-ten.tsx` |
| The start page's picture | `ExamplePicture` in `components/bands/example-picture.tsx`, its measures in `app/(public)/start.css` |
| One band through the saved lists: the last year on a phone, two on a computer, and fewer months where so many can't be drawn without hiding a fall (`historyOf`) | `RankHistory` in `components/bands/rank-history.tsx`; every figure is a rank that a list under it says; off the list it goes on unprinted, with "Not on the list" in the middle of every such stretch that has room for it, a few weeks off are no break, the best four weeks and today's rank are always there, no bend from one level to the next goes against the lists, each edge of a steep bend runs at least half as far as it drops (0.4 where it is crowded: `SLANT`, `TIGHT`) and so a climb of the last days begins some weeks early, and two weeks or more that were clearly better or worse (a quarter of a breadth, `FAR`) are a level of their own where there is room for one more, and it takes no more height than its band; only its drawing `HistoryShapes` beside it, data from `fetchTimeline` in `lib/stats/timeline.ts`, or `fetchHistory` in `lib/stats/detail.ts` for any artist, song or album |
| Two people's top tens side by side on any saved day | `AnyDay` in `components/friends/any-day.tsx`, its days from `fetchDays` in `lib/stats/friends-time.ts`; who had something first `TwoBands`, a named band for each, and nothing at all when a pause in the lists hides the answer (`whoFirst`); all of you `acrossOf` in `lib/stats/together.ts`, rows in `app/(protected)/dashboard/friends/together/page.tsx` |
| Whose lists a person may see, and what can be done between two people | `maySee` and `relationOf` in `lib/stats/friends.ts`, `FriendAction` in `components/friends/friend-action.tsx`; the flows prove for every address that closed lists leave no trace |
| Ranked row: picture, figure, name, and "Up 3" only where it moved | `RankRow` in `components/bands/rank-row.tsx`, inside `<ol className="rank-rows">`; all names of a list have one size, here and on every other list of names, long ones two lines, and only what would need three is smaller; `MoreRows` opens the rest. "Up 3" follows the last word of the name on its line, and has a line of its own only under a very long name or one in other signs. A name with Arabic, Thai or other tall signs gets `data-signs` (`signsOf`), here and in the bands |
| Cover | `components/bands/cover.tsx` |
| Geometry, inks and headline words, with tests | `lib/stats/bands.ts`, `lib/stats/history.ts` |
| The name of a page or person, one size and height everywhere, with its tabs | `PageHeading` and `TabLinks` in `components/page-heading.tsx`; pages never set its size. `--beside` is the room a picture beside it takes. Only the overview has a sentence there, `NewsHeading` |
| "Your number ones" on the lists | `NumberOnes` in `components/lists/number-ones.tsx`: an ink for each of the four who were there the longest of those whose name has room (`inkReigns`, `namedInside`), so that no ink is without a name, the others unprinted; a piece too short for its name has none, and where names stand outside, only one whose tick is under its own words is there, today's too (`labelsOf`); time without a list, also up to today, is two lines with nobody between them (`.one-none`) |
| Lists from before a person came, from Spotify's "Extended streaming history" | `lib/stats/past.ts` reads and counts it in the browser, `app/api/user/past/route.ts` saves only the lists, with names from Spotify. A saved list at exactly midnight UTC is one of these (`isPast`), so never save another one at that time. "Number one each December" on the tab "Year" is `yearsOf` in `lib/stats/number-ones.ts` |
| Top bar, floating bar, menus | `components/top-navigation.tsx`, `mobile-navigation.tsx`, `user-menu.tsx`; `LinkPending` in a link answers a tap at once while the next page is on its way. The public bar has its links and menu on the start page only (`start` on `PublicLayout`), and Home on the others, but not on a wrong address (`home={false}`), which has its own way back |
| The bar that shows and steers the person's own Spotify (nothing ever sounds from our page), and the dock that holds everything that floats | `lib/spotify/player-context.tsx`, `components/ui/floating-player.tsx`, `player.css`; put a new notice in `Dock` in `app/(protected)/layout.tsx` |
| Scrolling: the document scrolls, never `<main>`; where a page stood when it was left or loaded again, and the opened rows, are kept in the browser's history entry | `KeepPlace` in `components/keep-place.tsx`, `MoreRows`; the frame's measures `--under-bar`, `--over-dock` and `--player` (the height of all that floats, from `Dock` in `components/dock.tsx`) at the top of `app/parts.css` |
| What to say when our own database or Spotify does not answer | `whyMissing` in `lib/spotify/errors.ts`; never show missing data as an empty history |
| The page without a connection, and the switch to turn its worker off | `app/sw.js/route.ts`, `components/offline-page.tsx` |
| Spotify's logo | `SpotifyCredit` in `components/spotify-logo.tsx`: the logo alone, without words; it links to Spotify and stands on every page with their data |
| Button, field, radio, menu, dialog, toast, notice | `components/ui/` |
| Where the keyboard goes when a press takes its own button away | `changeAndFocus` in `lib/focus.ts` |
| Loading, empty, error, not found | `OverviewLoading` in `components/dashboard/overview-loading.tsx` and `ListLoading` in `components/lists/list-loading.tsx` take the places of the real page, and a loading screen imports the CSS of its page itself; `LoadingBands` and `EmptyBands` in `components/ui/empty-bands.tsx`, `components/trouble.tsx`, `.nobody-band` in `app/parts.css` for every wrong address; `CalmNotice` in `components/ui/notice.tsx` when a saved list still stands below the failure, `Notice` when nothing does; `PublicMessage` in `components/public-message.tsx` on public pages |
| Icons | `public/icon.svg`, then `node scripts/generate-icons.js` |

## Spotify Web API

Specification: https://developer.spotify.com/reference/web-api/open-api-schema-personal.yaml · Documentation: https://developer.spotify.com/personal/documentation/web-api · Index: https://developer.spotify.com/llms.txt

Spotify's rules for agents that build on a Personal app:

- Use the app's confirmed tier. If the tier is unknown, start with Personal. If the tier affects what you can build, ask the developer to select the app and check its Web API tier at https://developer.spotify.com/dashboard. A Client ID alone doesn't identify the tier. Find the matching guide and spec at https://developer.spotify.com/llms.txt.
- Use the OpenAPI spec as the source of truth for paths, parameters and schemas. Use only the endpoints in this spec. Others aren't available to Personal apps. Don't guess.
- Personal apps are for personal, non-commercial use. Only the app owner and up to 5 users added on the app's User Management page can use the app. Anyone else gets a 403, even after signing in successfully.
- Personal apps share request quotas across the developer account and also have rate limits. If the developer needs commercial use or a wider audience, point them to https://developer.spotify.com/business/apply and keep using the app's current tier while the application is pending.
- The app owner needs Spotify Premium, or every request returns 403. Users who sign in don't need Premium, except to control playback.
- For user data, use Authorization Code with PKCE, or Authorization Code if there's a secure backend. Use Client Credentials only for public data.
- Redirect URIs must use HTTPS, except loopback addresses like http://127.0.0.1:PORT/callback. Never use localhost or wildcards. Register loopback URIs with a port; with PKCE, any port works if the path matches. Tell the user the exact redirect URI to add, and how.
- Request only the scopes the app needs.
- If the app needs the Client Secret, create a .env file with a placeholder and ask the user to add the secret there. Never ask the user to paste the secret into the chat, and never expose it client-side.
- Store tokens securely, refresh them, and re-authorize when the refresh fails.
- On a 429, check the reason field in the response body. If it's QUOTA_EXCEEDED, stop calling the affected endpoints and don't retry automatically. Otherwise, wait for the time in the Retry-After header and retry a few times at most. Cache responses to stay within the quota.
- On a 403, tell the user the likely cause: the user isn't on the allowlist, the app owner isn't Premium, a scope is missing, or (for playback) the user isn't Premium.
- Handle every documented HTTP error and show a clear message to the user.
- Follow the Developer Terms: store or cache Spotify content only as strictly necessary, and never use it to train or feed a machine learning or AI model.
- Attribute Spotify content with the Spotify logo, as described in the Design Guidelines (https://developer.spotify.com/documentation/design).
