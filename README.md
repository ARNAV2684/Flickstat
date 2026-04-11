# FlickStat

**Stats that hit different.** A football analytics platform for the Premier League 2025/26 season.

## What It Does

FlickStat transforms raw match data into interactive visualizations -- heatmaps, shot maps, pass networks, radar charts, and more. Built for football nerds who want deeper insight than a box score.

**Data Sources:** Transfermarkt, WhoScored, Understat, TheSportsDB

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS 4, TypeScript |
| Backend | Python scrapers + resolvers |
| Database | Supabase (Postgres with RPC functions) |
| Design | Dark theme, glassmorphism, team-colour theming |

## Project Structure

```
frontend/          # Next.js app (pages, components, queries)
backend/           # Python data pipeline (scrapers, resolver, enrichment)
docs/              # Planning docs and project brief
```

## Getting Started

### Backend (Data Pipeline)

```bash
cd backend
python -m venv venv
source venv/bin/activate  # or venv\Scripts\activate on Windows
pip install -r requirements.txt
cp .env.example .env      # Fill in your Supabase credentials
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env.local  # Fill in your Supabase URL and anon key
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Pages

- **/** -- Landing page with stat cards, title race, form guide, golden boot race, xG performance
- **/player/[slug]** -- Player profiles with heatmap, shot map, pass map, radar chart
- **/team/[slug]** -- Team analytics with pass network, pressing zones, goal timing
- **/match/[slug]** -- Match analysis with shot map, momentum, formations, player comparison
- **/matches** -- Monthly match browser
- **/leagues** -- Coming soon (La Liga, Bundesliga, Serie A, Ligue 1)
- **/search** -- Player and team search
- **/about** -- About FlickStat

## Team

- **Mohammed Azeem** -- Data Engineer
- **Arnav Gupta** -- Product Lead
- **Vedant Narang** -- Frontend Engineer

## License

Private project. All rights reserved.
