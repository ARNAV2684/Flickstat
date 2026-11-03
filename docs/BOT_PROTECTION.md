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
- ~~**Door 2 was left open.**~~ **Closed in October 2026, see §9.** The key no longer ships in the browser and the anon role lost read access to the raw and bulk tables. It was done without the service-role swap this note warned about: the server still reads with the anon key, which is now simply never sent to a browser.

---

## 7. Open items

- [ ] **ASN rule for Tencent Cloud and OVH.** Superseded by the fuller list in §9.3, rule C. Observed at 2.3k and 1.0k requests/day from hosting networks. Stage with `--action log` first, confirm in the Traffic tab, then move to Challenge. Not yet done.
- [ ] **Confirm AI crawlers are not being challenged** — §4.
- [ ] **Confirm social preview cards still render** — §3.6.
- [ ] **Watch Vercel image-optimisation usage.** `/_next/image` was the single most-requested path (1.6k/day). Cached HTML is free; image transformations are metered, so bots inflate that line specifically. Vercel does not bill for blocked or challenged requests, so this should fall.

---

## 8. Related constraints worth knowing

- **Supabase is on the Pro plan but Micro compute** — 60 connections, 256MB shared buffers, the same as free tier. Pro bought backups and no auto-pausing, not headroom. More headroom needs a compute add-on, not a plan change.
- **The `anon` role has a 3-second `statement_timeout`** (`authenticated` and `authenticator` get 8s). The frontend reads as `anon`, so every page query has a 3s budget. Timing a query over the Supabase MCP runs it as `service_role`, which has **no** timeout — a query can look comfortable there and still fail in production.

---

## 9. October 2026: closing the database door, and making scraping expensive

**Why.** On 2026-10-17 Vercel Analytics showed 36% of visitors on GNU/Linux
(real desktop Linux is about 4%), 78% desktop, and one hour with a sudden spike of
~28 "visitors". Those ran JavaScript, so they were headless browsers that passed
the Challenge. Supabase logs for the same 24 hours showed ~15,000 page renders'
worth of server queries against 172 counted page views, and one query touching
2,615 different World Cup players in a day. Nobody was calling Supabase directly,
but anyone could have: the URL and anon key were in the page's JavaScript and the
anon role could read every table, including the 310 MB club event table.

### 9.1 What is in the code (branch `azeem/scrape-hardening`)

| Change | Where |
|---|---|
| **The Supabase key no longer reaches the browser.** Search, the matches calendar, recent searches and the five World Cup live widgets now go through our own routes and server actions. `lib/supabase/browser.ts` is deleted. | `app/api/search`, `app/api/matches`, `app/api/wc/live`, `app/api/wc/lineup`, `components/search/recent-searches-actions.ts` |
| **It cannot come back by accident.** Every Supabase client module starts with `import "server-only"`, so importing one from a `"use client"` file fails the build. | `lib/supabase/*.ts`, `lib/queries/search.ts` |
| **The anon role lost read access to the raw and bulk data** (98 readable tables and views down to 45) and lost every write grant. Eight read-only functions over raw data now run as owner, so the pages behind them still work. Dry-run tested under `set role anon` before applying. | `supabase/migrations/0143_lock_down_public_key.sql` |
| **Scripted user agents are denied** at the edge: HeadlessChrome, PhantomJS, python-requests/urllib/httpx, aiohttp, Scrapy, Go-http-client, node-fetch, undici, axios, libwww-perl, Wget, curl, HTTrack. Requests carrying an `Authorization` header are exempt, which keeps the revalidate pipeline working whatever the rule order. | `frontend/vercel.json` |
| **A trap link.** `/stats-export` is linked invisibly from the footer and disallowed in `robots.txt`. Only a script that follows every href and ignores robots.txt ever requests it. The route logs the hit and returns 404; the ban is rule A below. | `components/layout/footer.tsx`, `app/stats-export/route.ts`, `app/robots.ts` |
| **Site-wide queries use the shared remote cache** (`"use cache: remote"`) instead of per-instance memory, so a crawler spinning up new server instances no longer refetches them on each one. | search suggestions, competitions, upcoming fixtures, WC groups, WC upcoming fixtures |

The live widgets used to hold one Realtime socket per viewer. They now poll, but
every live route sends a short `s-maxage`, so the CDN answers all viewers of a
match from one database read every 2 to 5 seconds.

**Gotcha for future work:** a new table is still readable by anon by default
(pages expect that), but **a new raw or bulk table should be locked the way 0143
locks them**, and nothing in a `"use client"` file may build a Supabase client.
If a page goes empty after a new migration, check the grant before the query.

### 9.2 What `vercel.json` cannot do

Vercel only supports `deny` and `challenge` in `vercel.json`, matched on headers,
cookies, host and query. **Rate limits, ASN conditions and timed (persistent)
bans exist only in the dashboard.** Those are rules A to C below. Per Vercel's
own guidance, create each with action **Log** first, watch the Traffic tab for a
day, then switch to the real action.

### 9.3 Dashboard rules to add (Firewall, then Configure)

Order matters. Keep the existing `Allow authenticated revalidate pipeline`
bypass **first**.

**A. Scraper trap, timed ban** (persistent actions need the Pro plan)
- If **Request Path** equals `/stats-export`
- Then **Deny**, for **1 hour**

**B. Page crawling rate limit.** A backstop, not the main defence: §6 notes the
August scraper used many IPs at about one request each, which no rate limit
catches.
- If **Request Path** matches `^/(player|team|match|worldcup|compare)/`
- AND header `next-router-prefetch` is **missing**
- AND header `rsc` is **missing**
- Then **Rate Limit**: fixed window, **60 s**, **60 requests**, keyed by **IP**,
  then **Deny** (429), for **10 minutes**

The two header conditions matter. Next.js prefetches every visible link, so a
real reader on a list page can send dozens of prefetch requests a minute; those
carry `next-router-prefetch` or `rsc` and must not count. Start in Log mode and
check Googlebot does not trip it before enabling.

**C. Hosting networks (ASN).** Same principle as §3.5: name providers, never
"is a datacentre".
- If **ASN** is any of `16276` (OVH), `24940` (Hetzner), `14061` (DigitalOcean),
  `63949` (Linode/Akamai), `132203` and `45090` (Tencent Cloud), `45102`
  (Alibaba), `51167` (Contabo), `20473` (Vultr), `12876` (Scaleway), `9009`
  (M247), `60781` and `16265` (Leaseweb)
- Then **Challenge**, not Deny: a real person on a VPN exit can still pass

**Never add** Google (15169), Microsoft (8075), Amazon (16509, 14618) or Oracle
(31898). Googlebot and Bingbot crawl from the first two, Slack's and Discord's
link previews and Vercel's own image optimiser run on AWS, and our pipeline VM
is on Oracle.

### 9.4 Rotate the old key (dashboard, after this PR is live)

Taking the key out of the bundle does not un-leak the copies already out there.
Every key that shipped before this release keeps working until it is replaced.
**Do this only after the PR is deployed**, and in this order, or the pipeline
stops:

1. Supabase, Project Settings, **API Keys**: create a new **publishable** key and
   a new **secret** key.
2. Vercel env: set `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the new **publishable** key
   and redeploy. (The variable name is historical; the value is now only read on
   the server.)
3. Replace the **service-role** key everywhere the backend uses it with the new
   **secret** key: GitHub Actions secrets (`SUPABASE_KEY`), the Oracle pipeline
   VM, the relay VM, and any edge function secrets.
4. Only then, in API Keys, **disable the legacy JWT keys**. That kills every copy
   of the old anon key, and the old service-role key with it, which is why step 3
   comes first.

### 9.5 How to check it worked

- **Key gone:** in production, open DevTools and search all JS sources for
  `supabase.co`. Zero hits. (Verified in the local build output before merge.)
- **Edge rule:** `curl -A "python-requests/2.31" https://www.flickstat.com/`
  returns **403**, not the 429 challenge page.
- **Remote cache:** a day after deploy, `get_competitions` in the Supabase edge
  logs should run a handful of times rather than ~2,300. If it has not dropped,
  Vercel is not supplying a remote handler and the directive behaves like plain
  `"use cache"`, which is no worse than before.
- **Pages still render:** the dry run covered the functions, but open a club
  player page, a team page, a UCL match and a WC lineup once after deploy.
- **Social cards:** paste a link into WhatsApp (§3.6).

---

## 10. October 2026: header checks and crawler verification

A user agent is one line anyone can set, so the §9 denylist only catches
scripts that don't bother. This layer checks what a real browser sends and
verifies anything that claims to be a search engine.

### 10.1 What runs where

| Check | Where | Result |
|---|---|---|
| **No `user-agent` header, or an empty one** | `frontend/vercel.json`, first two rules | 403 at the edge |
| **Scripted user agents.** The §9 list plus `Python/` (aiohttp's default), `okhttp`, `Apache-HttpClient`, `Java/`, `Ruby`, `Dalvik` | `frontend/vercel.json`, third rule | 403 at the edge |
| **No `accept-language` header.** Every real browser sends it on every request; `requests`, `httpx`, Go and most headless setups do not. | `frontend/vercel.json`, fourth rule | 403 at the edge |
| **Claims to be a search engine** (Googlebot and Google's other crawlers, Bingbot, Applebot, YandexBot) | `frontend/proxy.ts` → `lib/bot-guard.ts` | 403 unless the IP passes the two-way DNS check below |

As in §9, every rule skips requests that carry an `Authorization` header, so
the revalidate pipeline keeps working.

### 10.2 Who is exempt from the `accept-language` rule, and why

- **Paths:** `/_next/*`, `/api/og/*`, `/opengraph-image*`, and anything ending
  in a static file extension (`robots.txt`, `sitemap.xml`, `ads.txt`,
  `llms.txt`, `manifest.json`, `sw.js`, images). Preview bots fetch OG images
  and crawlers fetch these files without sending the header.
- **Search engines**, by user agent, but only to reach `proxy.ts`. That is
  where they get verified. The check follows each engine's documented method:
  reverse-DNS the IP, require a hostname on the engine's own domain
  (`googlebot.com`, `google.com`, `search.msn.com`, `applebot.apple.com`,
  `yandex.*`), then resolve that hostname forward and require the same IP
  back. Each verdict is cached per IP per instance for 24 hours.
  - **`googleusercontent.com` is deliberately not accepted.** Every Google
    Compute Engine VM gets a reverse-DNS name under it, so accepting it would
    let anyone with a cheap VM pass as Googlebot. None of the Google user
    agents we match crawl from that domain.
  - **If DNS errors** (timeout or SERVFAIL, as opposed to "no record"), the
    request gets a **503 with `Retry-After: 120`**, cached for 1 minute. It is
    not let through, because whoever controls an IP's reverse zone can make its
    lookups time out on purpose. Crawlers treat a 503 as "retry later" and do
    not drop pages over a short outage, so a DNS outage still cannot take the
    site out of Google. A 503 that lasts for days would, so watch the
    `[bot-guard] DNS lookup failed` warning in the logs.
- **Social preview bots** (WhatsApp, X, Facebook/Meta, Slack, Discord,
  Telegram, LinkedIn, Reddit, Pinterest, Embedly) and **AI crawlers** (GPTBot,
  ChatGPT-User, OAI-SearchBot, ClaudeBot, Claude-User, Claude-SearchBot,
  PerplexityBot, Perplexity-User) are exempt **on user agent alone**. They
  publish no reverse-DNS scheme. Blocking them breaks link cards (§3.6) and AI
  discovery (§4). Vercel's managed Bot Protection still sits in front of them.
  This is a deliberate trade-off: a scraper can still get past the header check
  by claiming to be `Twitterbot`.

**DuckDuckBot is not exempt.** DuckDuckGo publishes an IP list, not a DNS
scheme. If its pages drop out of DuckDuckGo, add an IP-list check to
`lib/bot-guard.ts` rather than trusting the user agent.

**The two lists must stay in sync.** The crawler user agents in the
`accept-language` rule of `vercel.json` must match the `SEARCH_ENGINES`
patterns in `lib/bot-guard.ts`, plus the social and AI bots. JSON has no
comments, so the reminder lives in `bot-guard.ts`.

### 10.3 Things that will bite you

- **A new client that is not a browser** (a monitor, a webhook sender, a
  partner script) gets a 403 unless it sends `Authorization` or
  `accept-language`. Prefer `Authorization`.
- **A new image route outside `/api/og/`** gets a 403 from preview bots that
  send no `accept-language`. Add its path to the `src` exclusion in the fourth
  `vercel.json` rule.
- **`vercel.json` rules do not run under `next dev` or `next start`.** Only the
  `proxy.ts` crawler check can be tested locally.

### 10.4 How to check it worked (after deploy)

```bash
curl -s -o /dev/null -w "%{http_code}\n" -A "" https://www.flickstat.com/                    # 403: empty UA
curl -s -o /dev/null -w "%{http_code}\n" -A "Mozilla/5.0 Chrome/130" https://www.flickstat.com/  # 403: no accept-language
curl -s -o /dev/null -w "%{http_code}\n" -A "Googlebot/2.1" https://www.flickstat.com/          # 403: fails DNS check
```

Then:
- In Search Console, run **URL Inspection → Test live URL** on a player page.
  It must fetch successfully.
- Paste a link into WhatsApp and confirm the card still renders (§3.6).
- In Vercel's Traffic tab, confirm GPTBot and ClaudeBot are not under Denied.
