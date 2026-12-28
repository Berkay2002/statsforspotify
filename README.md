<div align="center">

<img src="public/icon.svg" alt="Upstage" width="120">

# Upstage

**See how your top artists move.**

It saves your Spotify top lists every day, and shows who climbed, who fell and who came back.

[**Open the app →**](https://upstage.berkay.se)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Schema Sync](https://github.com/Berkay2002/statsforspotify/actions/workflows/sync-supabase-schema.yml/badge.svg)](https://github.com/Berkay2002/statsforspotify/actions/workflows/sync-supabase-schema.yml)

[Features](#features) • [Screenshots](#screenshots) • [Getting started](#getting-started) • [How it works](#how-it-works)

</div>

---

Spotify only has your top lists as they are now. **Upstage** saves them once a day, so that you can see them change: every artist is a band that climbs, falls and crosses the others. The first list is there when you sign in, and the movement shows from the next day on.

Sign-in is by invitation for now, because Spotify lets a personal app have five users besides its owner. You can run your own copy, as described below.

![The start page: an example list, with bands that cross each other](docs/start.jpg)

## Features

### Your lists
- **Top artists, songs and albums** for about 4 weeks, about 6 months and about a year.
- **What moved** over those weeks, months or that year, drawn as bands from then to now. Press a band to see that artist through time, and once more to open its page.
- **One artist, song or album through time**, over every list that was saved
- **The years before you came**: ask Spotify for your extended streaming history and choose the file in the settings. The browser counts the old top lists from it, and the file never leaves your device.
- **Number one each December**

### Friends
- **Ask and accept** to become friends and see each other's lists
- **Any day**: both your lists as they were, who had an artist first, and all of you beside each other
- **Your choice of who sees yours**: everyone, friends only or nobody

### Music
- **Play songs on your Spotify**, on the phone, computer or speaker where it is open, and pause or skip them here. This needs Spotify Premium.
- **Follow artists** on Spotify

### Your data
- **Export** your saved lists as JSON or CSV, any time
- **Delete** your saved lists or your whole account, or disconnect Spotify
- **Dark and light**, made for the phone first, and it can be installed as an app

> [!NOTE]
> This is an independent project. It is not affiliated with, endorsed by, or sponsored by Spotify AB.

## Screenshots

| Phone | Computer |
| --- | --- |
| <img src="docs/overview-phone.jpg" alt="The overview on a phone" width="260"> | <img src="docs/overview.jpg" alt="The overview on a computer" width="640"> |

The artists, songs and pictures are made up.

## Getting started

### Prerequisites

- [Bun](https://bun.sh) (recommended) or Node.js 20.9+
- A [Supabase](https://supabase.com) project
- A [Spotify Developer](https://developer.spotify.com/dashboard) app

### 1. Install

```bash
git clone https://github.com/Berkay2002/statsforspotify.git
cd statsforspotify
bun install
```

### 2. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Apply the schema in [`supabase/schema/schema.sql`](supabase/schema/schema.sql). Row Level Security is part of the schema — every table is locked to its owner.
3. Under **Authentication → Providers → Spotify**, paste your Spotify client ID and secret, and set the callback URL to `https://<your-project>.supabase.co/auth/v1/callback`.
4. In the Spotify dashboard, add that same callback URL as a redirect URI.

The app requests these scopes:

```
user-read-email  user-top-read  user-follow-read  user-follow-modify
user-modify-playback-state  user-read-playback-state
```

### 3. Configure environment

Copy `.env.example` to `.env.local` and fill it in. The file says where to find each value.

The two Supabase values are required. The two Spotify values let the server renew a person's Spotify key after its first hour; without them everybody has to connect Spotify again each hour.

> [!WARNING]
> `.env*` is gitignored, except the example. Never commit real keys — the anon key is public by design, but anything else belongs in your host's secret store.

### 4. Run it

```bash
bun run dev
```

Open <http://localhost:3000>.

## How it works

1. **Connect** — Spotify OAuth through Supabase starts the session.
2. **Read** — your top artists, top songs and profile load from the Spotify Web API; your top albums are counted from those songs.
3. **Snapshot** — ranking positions are written to Postgres, once per day (UTC).
4. **Compare** — the bands, the lists and the friends' pages show how the saved lists differ.

Snapshots are triggered automatically when you open the dashboard. For a server-side schedule, the Supabase Edge Function in [`supabase/functions/collect-snapshots`](supabase/functions/collect-snapshots) can run on `pg_cron`. `/api/snapshot` only saves the lists of whoever is signed in, and answers 401 to anyone else.

## Tech stack

| Layer      | Choice                                                      |
| ---------- | ----------------------------------------------------------- |
| Framework  | Next.js 16 (App Router) + React 19                          |
| Database   | Supabase — Postgres, Auth, Edge Functions, RLS on all tables |
| Styling    | Tailwind CSS v4 and own parts on Radix, Lucide icons      |
| Runtime    | Bun (or Node.js 20.9+), deployed on Vercel                    |

## Project structure

```
app/
  (public)/     Start page, auth callback, privacy, terms
  (protected)/  Dashboard, profile — auth required
  api/          Snapshots, friends, artists, the player, user data
components/
  bands/        The drawings of ranks through time
  ui/           Buttons, fields, menus, dialogs, states
lib/
  spotify/      Spotify API layer and types
  stats/        Geometry of the bands, history, comparisons
  supabase/     Clients and generated types
supabase/
  schema/       Authoritative schema.sql
  functions/    Edge Functions
proxy.ts        Auth middleware for protected routes
```

## Scripts

| Command                        | What it does                           |
| ------------------------------ | -------------------------------------- |
| `bun run dev`                  | Start the dev server                   |
| `bun run build`                | Production build                       |
| `bun run start`                | Serve the production build             |
| `bun run lint`                 | ESLint                                 |
| `bun run typecheck`            | TypeScript                             |
| `bun run test`                 | Unit tests                             |
| `scripts/stand-in/run.sh`      | The app against made-up accounts, without Supabase or Spotify |
| `bun run validate:schema-sync` | Check generated types match the schema |

> [!TIP]
> `lib/supabase/database.ts` is generated from the database — don't edit it by hand. A daily GitHub Action keeps it and `schema.sql` in sync.

## Deploying

Deploy to [Vercel](https://vercel.com/new), set the two `NEXT_PUBLIC_SUPABASE_*` variables, `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in the project settings, then add your production domain to both the Spotify app's redirect URIs and Supabase's allowed redirect URLs.
