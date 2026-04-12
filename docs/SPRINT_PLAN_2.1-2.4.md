# FlickStat Production Sprint Plan (2.1 – 2.4)

**Date:** April 12, 2026
**Team:** Arnav (sprints + backend) | Teammate (frontend optimization)
**Repo:** github.com/ARNAV2684/Flickstat (private)
**Live:** flickstat.com (Vercel)

---

## How We Work (Branch Strategy)

We NEVER push directly to `main`. Every change goes through a feature branch + Pull Request.

```
main (production — always working, auto-deploys to flickstat.com)
  │
  ├── arnav/sprint-2.1-caching        ← Arnav's branch
  ├── arnav/sprint-2.2-seo            ← Arnav's branch
  ├── arnav/sprint-2.3-images         ← Arnav's branch
  ├── arnav/sprint-2.4-monitoring     ← Arnav's branch
  │
  └── <your-name>/frontend-optimization  ← Teammate's branch
```

### Git Commands (for every sprint)

```bash
# 1. Start from latest main
git checkout main
git pull origin main

# 2. Create your branch
git checkout -b <your-name>/<feature-name>

# 3. Work + commit (repeat as needed)
git status                          # check what changed
git add <specific-files>            # NEVER use "git add ." — can leak .env
git commit -m "describe what you did"

# 4. Push (triggers Vercel preview deployment automatically)
git push -u origin <your-name>/<feature-name>

# 5. Open a Pull Request
gh pr create --title "Feature: ..." --body "..."
# OR do it on github.com

# 6. After PR is merged, start next feature
git checkout main
git pull origin main
git checkout -b <your-name>/<next-feature>
```

### If someone else merged while you're working

```bash
git checkout main
git pull origin main
git checkout <your-branch>
git rebase main                # puts your commits on top of their changes
```

### How Vercel fits in

| Event | What happens |
|-------|-------------|
| Push to any branch | Vercel builds a **preview** (unique URL like `flickstat-git-branch-name.vercel.app`) |
| Open/update a PR | Preview URL appears as a comment on the PR |
| Merge to `main` | **Production deployment** → flickstat.com updates automatically |

---

## CI Pipeline (GitHub Actions)

A workflow at `.github/workflows/ci.yml` runs on every PR:
1. Type checks (`tsc --noEmit`)
2. Builds (`npm run build`)

If either fails, GitHub blocks the merge. This protects production.

**Setup required:** Add these as GitHub repository secrets (Settings > Secrets > Actions):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## Conflict Prevention Rules

| Arnav is working on | Teammate should avoid |
|---------------------|----------------------|
| `lib/queries/*.ts` (adding caching) | These query files |
| `next.config.ts` (enabling cacheComponents) | This config file |
| `app/layout.tsx` (adding Analytics/Sentry/SEO) | This layout file |
| Page files (adding generateStaticParams) | Page-level exports |
| New files: `sitemap.ts`, `robots.ts`, `proxy.ts` | N/A (new files) |

| Teammate is working on | Arnav should avoid |
|------------------------|-------------------|
| Component files (`components/**`) | Component internals |
| CSS / Tailwind changes | Styling |
| Component refactoring | Component structure |

**Danger zones** (both might touch — communicate first):
- `app/layout.tsx`
- `next.config.ts`
- Page files (`app/player/[slug]/page.tsx`, etc.)

---

## Sprint 2.1 — Static Generation + Caching

**Branch:** `arnav/sprint-2.1-caching`
**Owner:** Arnav

### Problem
Every page renders dynamically on every request. The `cache: 'no-store'` on the Supabase client defeats all ISR/caching. Even though `revalidate = 3600` is set on pages, it does nothing. Every visit = 7+ Supabase queries = slow page loads.

### What changes
- Enable Next.js 16's `cacheComponents: true` in `next.config.ts`
- Add `'use cache'` + `cacheLife("hours")` to all ~40 query functions (player, team, match, landing)
- Add `generateStaticParams()` to player page (590 slugs) and team page (20 slugs)
- Match page already has `generateStaticParams` — just remove old `revalidate` export
- Remove old `export const revalidate` from all pages (replaced by function-level caching)
- Search queries stay uncached (must be real-time)

### Result
- Pages pre-built at deploy time (CDN-served, ~50ms instead of ~800ms)
- Query results cached for 1 hour, then background-refreshed
- Build log shows `○` (static) or `◐` (PPR) instead of `ƒ` (dynamic)

### Files touched
- `frontend/next.config.ts`
- `frontend/lib/queries/player.ts`
- `frontend/lib/queries/team.ts`
- `frontend/lib/queries/match.ts`
- `frontend/lib/queries/landing.ts`
- `frontend/app/page.tsx`
- `frontend/app/player/[slug]/page.tsx`
- `frontend/app/team/[slug]/page.tsx`
- `frontend/app/match/[slug]/page.tsx`

---

## Sprint 2.2 — SEO Package

**Branch:** `arnav/sprint-2.2-seo`
**Owner:** Arnav

### Problem
Google has zero knowledge of FlickStat. No sitemap, no robots.txt, no structured data, no canonical URLs. 990 pages of content completely invisible to search engines. Searching "Erling Haaland xG stats" will never show FlickStat.

### What changes
- Create `app/sitemap.ts` — auto-generates XML with all 990 URLs (590 players + 20 teams + 380 matches)
- Create `app/robots.ts` — tells search engines "crawl everything, here's the sitemap"
- Add `metadataBase: new URL("https://flickstat.com")` to `app/layout.tsx` — auto-generates canonical URLs
- Add JSON-LD structured data (BreadcrumbList) to player, team, and match pages
- Submit sitemap to Google Search Console (manual step)

### Result
- Google discovers and indexes all 990 pages
- Rich breadcrumb results in search (Home > Players > Erling Haaland)
- Canonical URLs prevent duplicate content penalties

### Files touched
- `frontend/app/sitemap.ts` (NEW)
- `frontend/app/robots.ts` (NEW)
- `frontend/app/layout.tsx`
- `frontend/app/player/[slug]/page.tsx`
- `frontend/app/team/[slug]/page.tsx`
- `frontend/app/match/[slug]/page.tsx`

---

## Sprint 2.3 — Image Optimization

**Branch:** `arnav/sprint-2.3-images`
**Owner:** Arnav

### Problem
All 47 images use raw `<img>` tags. This means:
- **No WebP conversion** — browsers download full PNGs (30-50% larger than needed)
- **No lazy loading** — every image loads immediately, even below the fold
- **No CDN optimization** — images served at original resolution even when displayed at 16x16px
- **Layout shift** — images pop in and push content around (bad CLS score)
- **Hurts Google ranking** — poor Core Web Vitals = lower search position

### What changes
- Replace `<img>` with Next.js `<Image>` component in all 15 components (47 instances)
- Set explicit width/height on every image (prevents layout shift)
- Add `priority` to player header photo (above-fold LCP image)
- Remove `unoptimized` flag from next.config (was disabling optimization in dev)

### Result
- Images auto-convert to WebP (smaller files)
- Lazy-load by default (offscreen images don't load until scroll)
- Served through Vercel's image CDN with caching
- Better Lighthouse scores

### Files touched (15 components)
- `components/player/player-header.tsx`
- `components/home/top-performers.tsx`
- `components/home/golden-boot-race.tsx`
- `components/home/stat-card.tsx`
- `components/home/featured-match.tsx`
- `components/home/fixtures-section.tsx`
- `components/home/this-month.tsx`
- `components/home/form-table.tsx`
- `components/home/xg-splits.tsx`
- `components/cards/match-result.tsx`
- `components/cards/mini-shot-map.tsx`
- `app/matches/page.tsx`
- `components/search/player-search-card.tsx`
- `components/match/*.tsx` (7 files: heatmap, formation, momentum, flank, preview, scatter, stat-bars, pass-network)

---

## Sprint 2.4 — Monitoring + Hardening

**Branch:** `arnav/sprint-2.4-monitoring`
**Owner:** Arnav

### Problem
FlickStat is flying blind:
- **No traffic data** — no idea how many people visit or which pages are popular
- **No performance data** — don't know Core Web Vitals scores (Google uses these for ranking)
- **No error tracking** — if a page crashes, users see a blank screen and you never know it happened
- **Search fires too early** — 2-character minimum means "Ma" triggers searches for Manchester, Maguire, Maddison — wasting Supabase calls
- **No abuse protection** — anyone can spam your API endpoints

### What changes

| Tool | What it does | Cost |
|------|-------------|------|
| **Vercel Analytics** | Page views, traffic sources, load times | Free |
| **Vercel Speed Insights** | Core Web Vitals (LCP, CLS, FID) | Free |
| **Sentry** | Error tracking — catches JS crashes with full stack traces | Free (5K errors/month) |

- Install `@vercel/analytics` and `@vercel/speed-insights`, add to layout
- Set up Sentry via wizard (`npx @sentry/wizard -i nextjs`)
- Change search minimum from 2 → 3 characters
- Add rate limiting via `proxy.ts` (Next.js 16's renamed middleware) — 100 req/min per IP

### Files touched
- `frontend/app/layout.tsx`
- `frontend/components/search/search-input.tsx`
- `frontend/lib/queries/search.ts`
- `frontend/proxy.ts` (NEW)
- `frontend/package.json` (new deps)
- Sentry config files (auto-generated by wizard)

---

## Execution Timeline

```
Phase 0   CI pipeline + GitHub secrets setup          ✅ Done
Sprint 2.1  Caching + static gen (FOUNDATION)         → Branch + PR
Sprint 2.2  SEO (depends on 2.1)                      → Branch + PR
Sprint 2.3  Images (independent)                      → Branch + PR
Sprint 2.4  Monitoring (last layer)                   → Branch + PR
```

Each sprint: branch → code → push → Vercel preview → PR → review → merge → next sprint.

---

## Tech Stack Reference

- **Framework:** Next.js 16.2.3 (App Router)
- **Database:** Supabase (Postgres + 48 RPC functions)
- **Hosting:** Vercel (auto-deploy from GitHub)
- **Domain:** flickstat.com
- **Data:** 590 players, 20 teams, 380 matches, 471K+ events
