# FlickStat Frontend

Next.js app for FlickStat — a football analytics platform for the Premier League 2025/26 season.

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19
- **Styling:** Tailwind CSS 4
- **Database:** Supabase (Postgres RPCs)
- **OG Images:** `@vercel/og`
- **Language:** TypeScript

## Getting Started

```bash
# Install dependencies
npm install

# Copy environment variables
cp .env.example .env.local
# Then fill in your Supabase URL and anon key

# Run dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project Structure

```
app/                  # Next.js App Router pages
  page.tsx            # Landing page
  about/              # About page
  player/[slug]/      # Player profiles
  team/[slug]/        # Team profiles
  match/[slug]/       # Match analytics
  matches/            # Matches list (month picker)
  leagues/            # Leagues (coming soon)
  search/             # Search
  api/og/player/      # Dynamic OG image generation

components/
  cards/              # Feed cards (stat sparks, shot maps, etc.)
  home/               # Landing page sections (title race, form guide, etc.)
  layout/             # Header, footer, bottom nav
  match/              # Match page components (shot map, momentum, formations)
  player/             # Player page components (heatmap, radar, pass map)
  search/             # Search input and result cards
  team/               # Team page components (pass network, pressing zones)
  ui/                 # Shared UI components

lib/
  queries/            # Supabase RPC query functions
  supabase/           # Supabase client
  utils/              # Helpers (slugify, team names, card rotation, etc.)

types/                # TypeScript interfaces
```

## Environment Variables

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous (public) key |

## Design System

- Dark theme with glassmorphism cards
- Team-colour theming on player/team pages
- Mobile-first PWA layout with bottom navigation
- Mono font for stat labels, Outfit for headings
