# Bot Protection & Vercel Firewall

**Status:** live in production since 2026-08-28.
**Where the config actually lives:** the Vercel dashboard and the `vercel firewall` CLI — **not this repo.** That is exactly why this file exists. Nothing in the codebase reveals that a firewall is in front of it, so anyone reading the code alone will misdiagnose the symptoms listed below.

---

## 1. Read this first if something is being blocked

Before changing anything, check whether the firewall is the cause:

```bash
vercel firewall overview          # what is live
vercel firewall rules list --expand
```

**Do not "fix" a blocked request by turning Bot Protection off.** It is doing its job. Find out which rule matched instead:

```
https://vercel.com/arug2004-gmailcoms-projects/flickstat/firewall
→ Traffic tab → filter by rule / user agent / ASN
```

---

## 2. Current configuration

| Layer | Setting | Managed where |
|---|---|---|
| **DDoS Mitigation** | Active (system) | Automatic, always on, free |
| **Bot Protection** (managed ruleset) | **Challenge** | Dashboard only |
| **AI Bots** (managed ruleset) | **Allow** — deliberate, see §4 | Dashboard only |
| Custom rule: `Allow authenticated revalidate pipeline` | **Bypass** | CLI or dashboard |

The custom rule:

```
path starts with       /api/revalidate
header[Authorization]  exists
→ Bypass (skips all firewall checks, including managed rulesets)
```

**Managed rulesets are not visible to the CLI.** `vercel firewall overview` shows custom rules only. If you need to know whether Bot Protection is on, look at the dashboard — there is no command for it.

---

## 3. Things that will bite you

### 3.1 A new API route is NOT covered by the bypass

The bypass is scoped to `/api/revalidate` **and** requires an `Authorization` header. That was deliberate — a blanket `/api/*` bypass would hand every future endpoint an unfiltered path to the origin.

**If you add an API route that a script calls, it will be challenged and fail.** A script cannot solve a JS challenge, so it will look like a mysterious timeout or an empty response with no error in your logs.

Either extend the rule, or add a sibling rule for the new path:

```bash
vercel firewall rules add "Allow <thing>" \
  --condition '{"type":"path","op":"pre","value":"/api/<route>"}' \
  --condition '{"type":"header","op":"ex","key":"Authorization"}' \
  --action bypass --yes
vercel firewall publish --yes      # staged until published
```

### 3.2 `curl` against production is supposed to fail

```bash
curl https://www.flickstat.com/     # → 429 / "Vercel Security Check"
```

**This is correct behaviour, not an outage.** Bot Protection challenges non-browser clients, and `curl` is the canonical one. Spoofing a browser `User-Agent` does not help — the check is on the TLS fingerprint, not the header. Verified bots (Googlebot, Bingbot) are identified by IP and reverse DNS, so claiming to *be* Googlebot in a header achieves nothing either.

To test production, use a real browser. To test rendering, run the dev server locally.

### 3.3 The scrape pipeline depends on the bypass rule

`backend/` calls `POST /api/revalidate` with `Authorization: Bearer <REVALIDATE_SECRET>` after each run. That request is a Python script, so **Bot Protection would block it** if the bypass rule were removed or the header dropped.

**Failure mode is silent.** The pipeline gets a challenge page instead of a 200, the site simply stops updating, and nothing goes red. If data looks stale, check the firewall before debugging the pipeline.

### 3.4 Never add a geography-based rule

The scraper traffic came predominantly from Singapore, then stopped. It will come back from somewhere else — rotating region is trivial and free for whoever runs it.

Blocking a country punishes real users to catch machines that have already moved. **Block by ASN (hosting network) or by behaviour instead.** Nobody browses football statistics from a rented server; plenty of real people browse from any given country.

### 3.5 Do not block Google or Microsoft ASNs

If you write an ASN rule, note that **Google Cloud (AS15169) is the same network Googlebot crawls from**, and Microsoft (AS8075) hosts both Azure and Bingbot. A blanket "block datacentres" rule removes the site from Google and Bing.

Name specific hosting providers (Tencent Cloud, OVH, DigitalOcean, Hetzner, Linode). Never block by "is a datacentre" alone.

### 3.6 Social preview bots are 41% of referred traffic

When a link is shared on X, Instagram, Reddit, Facebook or Slack, those platforms send a bot to fetch the page and build the preview card. Over 12 months, social sent **564 referred visitors** — second only to search.

**If preview bots get challenged, shared links render as bare URLs and click-through collapses.** Vercel's managed ruleset should exempt verified bots, but after any bot-rule change, paste a link into WhatsApp or a tweet draft and confirm the card still renders. This fails silently and invisibly.

### 3.7 Measure with pages-per-visitor, not visitor count

After enabling protection, **visitor count drops** — that is the point, they were not people. Judging by that number will look like a regression.

| Signal | Before (Aug 25–27) | Healthy |
|---|---|---|
| Visitors | 421 / 3 days | much lower |
| **Pages per visitor** | **1.29** | **> 2.5** |
| Bounce rate | 87% | 50–60% |

If referred traffic falls alongside total traffic, something real got blocked — roll back.

---

## 4. Why AI Bots is set to Allow

This is a deliberate product decision by Arnav, not an oversight. **Do not "fix" it.**

GPTBot, ClaudeBot and similar are allowed through so Flickstat can be surfaced and cited by AI assistants. The cost is real (training crawlers take data and send nothing back) and the current return is small (`chatgpt.com` sent 19 visitors in 12 months) — but discovery matters more than data protection at this size, and the data is public football statistics either way.

**Open question, worth verifying:** Bot Protection challenges "non-browser sources, excluding verified bots." AI crawlers *are* non-browser sources. If Vercel does not count them as verified, Bot Protection may challenge them anyway and silently cancel out the Allow setting. Check the Traffic tab for `GPTBot` / `ClaudeBot` / `OAI-SearchBot` / `PerplexityBot` — if they appear under Challenged rather than Allowed, add a bypass rule for them.

---

## 5. The investigation (so nobody repeats it)

Roughly **91% of traffic was automated** when this was set up. The evidence, in order of how conclusive it was:

**Pages-per-visitor split it cleanly.** Countries sending the most "visitors" read ~1.1 pages each; countries sending one or two read 5–11 pages each. Scripts do not persist cookies, so every request counts as a fresh visitor.

```
Singapore + USA + China :  384 visitors → 436 views → 1.14 pages each
Everyone else           :   37 visitors → 108 views → 2.92 pages each
```

**Referrers confirmed it.** Total referred traffic over 12 months: **1,387 visitors** — under 4/day — against ~140 visitors/day at the time. **~97% of traffic arrived with no referrer at all**, on a site running no marketing.

### What was ruled out — do not re-investigate these

- **Supabase API scraping.** 98,488 `/rest/v1/` requests in 24h were almost entirely first-party: Vercel SSR (36k), a developer laptop (49k), GitHub Actions (3.5k), the Python pipeline. Only **58 requests** came from browser user-agents. Nobody is using the anon key to bulk-export.
- **Credential stuffing on `/login`.** 873 hits/day looked alarming and is benign: `/auth/v1/token` shows **12 successes and zero failures**, and login is magic-link + Google OAuth with no password field — there is nothing to brute-force. The hits come from the "Sign in" link in the global header (`components/layout/account-nav.tsx`), which every crawled page carries.

### A measurement trap

Page scraping is **invisible in Supabase logs**. Pages are cached with `cacheLife("max")`, so a scraper hitting them is served by Vercel's cache and never touches the database. "No scraper in Supabase" says nothing about page scraping — check Vercel's firewall log instead.

The Vercel firewall traffic log only retains **Live / Past Hour / Past Day**. Historical spikes roll off. Log Drains are needed for anything older.

---

## 6. What was deliberately not built

- **No country blocking** — §3.4.
- **No rate limiting as the primary defence.** The scraper used many IPs making ~1 request each. Rate limiting catches the opposite shape (one IP, many requests) and would have done nothing.
- **No Log-mode staging for Bot Protection.** Evidence was strong enough, and Challenge (unlike Deny) gives a misidentified human a way through.
- **Door 2 was left open.** `NEXT_PUBLIC_SUPABASE_ANON_KEY` ships in the browser bundle by design, and every table has anon-read RLS, so the data is directly queryable via PostgREST (`db_max_rows = 10000`). Nobody is doing this today, so closing it was not worth the risk. If it ever needs closing: 24 of 25 importers of `lib/supabase/client.ts` are already server-side; only `app/matches/matches-client.tsx` would need moving before anon could lose table reads and server reads switch to the service-role key. **Do not attempt casually — leaking the service key into client code is far worse than the problem.**

---

## 7. Open items

- [ ] **ASN rule for Tencent Cloud and OVH.** Observed at 2.3k and 1.0k requests/day from hosting networks. Stage with `--action log` first, confirm in the Traffic tab, then move to Challenge. Not yet done.
- [ ] **Confirm AI crawlers are not being challenged** — §4.
- [ ] **Confirm social preview cards still render** — §3.6.
- [ ] **Watch Vercel image-optimisation usage.** `/_next/image` was the single most-requested path (1.6k/day). Cached HTML is free; image transformations are metered, so bots inflate that line specifically. Vercel does not bill for blocked or challenged requests, so this should fall.

---

## 8. Related constraints worth knowing

- **Supabase is on the Pro plan but Micro compute** — 60 connections, 256MB shared buffers, the same as free tier. Pro bought backups and no auto-pausing, not headroom. More headroom needs a compute add-on, not a plan change.
- **The `anon` role has a 3-second `statement_timeout`** (`authenticated` and `authenticator` get 8s). The frontend reads as `anon`, so every page query has a 3s budget. Timing a query over the Supabase MCP runs it as `service_role`, which has **no** timeout — a query can look comfortable there and still fail in production.
