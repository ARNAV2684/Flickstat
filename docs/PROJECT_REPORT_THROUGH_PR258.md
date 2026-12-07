# FlickStat — Complete Recoverable Product, Engineering, PR History, and Metrics Inventory Through PR #258

**Report date:** November 15, 2026  
**Implementation cutoff:** PR #245 merge, `2aeca73c67948dd832c51ab3e027469747d43c22` (November 8, 2026)  
**Telemetry snapshot:** approximately 05:52–05:58 UTC on November 15, 2026  
**Production website:** https://www.flickstat.com  
**Repository:** https://github.com/ARNAV2684/Flickstat  
**Updated through:** PR #258 merge, `b7efd5f48084d85b7e8cb693d24c352dd789103e` (November 22, 2026). See **Part VI**.

> **Expanded historical edition:** all PR numbers #1–#245 are accounted for: **241 merged, 4 closed without merge**. The code snapshot also contains overlapping FPL data-modelling work associated with #246, inherited via the #244 branch. Later #247 and open #248 are excluded as new achievements.
>
> **Update through #258 (November 22, 2026):** Part VI adds PRs #246–#258: 11 merged, #250 closed (its commits landed via #253), #251 unused. **Every production deployment after #245 was canceled by the Ignored Build Step, so www.flickstat.com still serves #245.** Parts I–V otherwise describe the #245 code, and the Part II telemetry is still the November 15 snapshot.
>
> **Availability correction:** World Cup capabilities are historical/retained achievements, but `/worldcup` pages deliberately return 404 in the selected source revision. System light/dark support exists, while the manual theme-toggle component is not mounted. Installed BotID is not verified as integrated. See sections 37–38.

## Report navigation

- **Part I:** product, platform, and technical achievements.
- **Part II:** measured visitors, countries, caching, images, compute, and regions.
- **Part III:** defensible reusable claims and limitations.
- **Part IV:** expanded historical audit, exact mechanics, implementation detail, corrections, and follow-ups.
- **Part V:** every PR #1–#258; route catalog; query/API surface; migrations; backend modules; component families; all country entries; tracked-file manifest.
- **Part VI:** addendum for PRs #246–#258: what changed, production deployment status, footprint, updated follow-ups.


---

## Executive summary

FlickStat has evolved from a Premier League statistics website into a production football analytics platform encompassing multi-provider data engineering, interactive tactical visualizations, an original statistical grading system, live tournament coverage, a prediction game, and personalized fantasy-football tools.

Its principal achievement is the complete delivery chain:

> Fragmented football data → canonical identities → derived analytics → interactive visualizations → personalized products → a deployed service with measured traffic.

### Verified headline figures

| Category | Result | Scope |
|---|---:|---|
| Analytics visitors | **13,209** | Lifetime analytics, April 11–November 15, 2026 |
| Page views | **36,918** | Lifetime analytics |
| Countries and territories represented | **121** | Lifetime analytics country codes |
| Recent analytics visitors | **6,713** | October 16–November 15, partial current day |
| Recent page views | **9,621** | Same recent window |
| CDN requests | **Approximately 621,100** | Recent production window |
| Requests with HIT or STALE cache outcomes | **70.45%** | Calculated against all recent production requests |
| Image size reduction, volume-weighted | **86.34%** | Measured source/output transformation byte totals |
| Function invocations | **158,820** | Recent production window |
| Cold-start share | **1.20%** | Recent production function invocations |
| Function duration, p75 | **915 ms** | Recent production invocations; not page-load time |
| Function execution region | **Frankfurt, Germany (`fra1`)** | All measured recent production invocations |
| Edge regions handling requests | **19** | Recent production window |
| Merged pull requests numbered #1–#245 | **241** | Plus 4 closed-unmerged entries |
| Merged pull requests numbered #1–#258 | **252** | *Updated through #258*: plus 5 closed-unmerged; #251 unused |

### Essential interpretation notes

1. **Visitors are not registered users or lifetime-distinct people.** Vercel uses anonymous visitor identifiers that reset daily. Someone visiting on different days can count again.
2. **Traffic is not verified human-only demand.** China accounts for 46.2% of lifetime analytics visitors and 79.7% of recent analytics visitors. This is a concentration worth investigating, not proof that all such traffic is automated.
3. **Built, merged, deployed, and tested are different states.** Features below are supported by inspected implementation and release evidence; not every user flow was individually exercised in a browser.
4. **This edition pins implementation to PR #245, not current `main`.** The retained telemetry was collected November 15. The November 11 security upgrade is outside the implementation cutoff.
5. **Infrastructure and analytics count different things.** CDN requests include assets, API traffic, and automated activity; page views and visitors come from Web Analytics.
6. **This report did not change project configuration, subscriptions, or billing.**

---

# Part I — Product and Technical Achievements

## 1. Product evolution and competition coverage

FlickStat started with Premier League analytics and expanded into several connected football experiences:

- Premier League league hubs, players, teams, matches, and advanced analytics.
- La Liga coverage using the multi-competition application and data infrastructure.
- Multiple-season support for relevant player, team, and match views.
- World Cup 2026 coverage across tournament, group, nation, player, and match surfaces.
- Champions League 2025/26 knockout coverage retained in source as an archive implementation.
- A competition registry that drives available coverage and navigation instead of maintaining separate hardcoded applications for every league.

**Product significance:** the platform can move between league seasons and major tournaments while retaining historical coverage.

**Boundary:** verified club-league coverage is Premier League and La Liga. References to additional leagues in older planning material should not be presented as completed coverage.

**Evidence:** [Multi-competition release, PR #180](https://github.com/ARNAV2684/Flickstat/pull/180).

## 2. Player-analysis product

Player profiles provide a combination of conventional statistics and spatial analysis:

### Identity and context

- Biography and club information.
- Position and role information.
- Contract information where available.
- Season selection.
- Match-level filtering.

### Performance analysis

- Season totals and advanced statistics.
- Interactive shot maps and shot-level detail.
- Touch heatmaps and positional zones.
- Pass maps, including progressive passes, key passes, corners, and receiver information.
- Defensive-action maps.
- Radar charts and peer percentiles.
- Flickstat Grades and component breakdowns.
- Fantasy information alongside football-performance analysis.

### Goalkeeper-specific analysis

- Save maps.
- Sweeper maps.
- Goalkeeper action breakdowns.
- Goalkeeper-specific peer comparisons and grading aspects.

**Product significance:** users can investigate how and where a player contributes, not just goals, assists, and appearances.

**Evidence:** [Player-page implementation](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/player/%5Bslug%5D/page.tsx).

## 3. Flickstat Grades

Flickstat Grades is an original, explainable statistical interpretation layer built from performance percentiles.

### Aspects

For outfield players, the system includes:

- Finishing.
- Creativity.
- Progression.
- Distribution.
- Defending.

For goalkeepers, the aspects include:

- Shot-stopping.
- Command.
- Sweeping.
- Distribution.

### Eight club-football roles

1. Goalkeeper.
2. Centre-back.
3. Full-back.
4. Defensive midfielder.
5. Central midfielder.
6. Attacking midfielder.
7. Winger.
8. Striker.

### Engineering and product decisions

- Players are compared with appropriate role peers rather than only broad position buckets.
- Overall grades use role-specific weights.
- A striker's finishing contributes much more heavily than a centre-back's finishing.
- Aspect definitions are shared where appropriate across club and World Cup grading.
- Component percentiles are available for transparent breakdowns.
- Minutes/eligibility thresholds and small-sample corrections reduce misleading rankings.
- Grades feed profile cards, leaderboards, badges, and tier lists.

**Important limitation:** this is a deterministic, rules-based statistical system. The inspected implementation does not establish a trained AI or machine-learning grading model. Grading quality also depends on available source metrics; the World Cup grading code documents limitations in its goalkeeper shot-stopping inputs.

**Evidence:** [Role-based grading engine](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/utils/grades-club.ts), [World Cup engine](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/utils/wc/grades.ts).

## 4. Team-analysis product

Team pages combine season context, tactical patterns, and comparative analysis:

- Squad lists.
- Formation displays.
- Fixtures and results.
- Standings and form.
- League-position trajectories.
- Passing networks.
- Chance-creation analysis.
- Goal-timing analysis.
- Pressing-zone maps.
- PPDA and pressing comparisons.
- Foul and discipline analysis.
- Team-related media and highlights.

### Data-correctness achievements

The October team-page rebuild addressed errors underneath the visualizations:

- Duplicate provider mappings that inflated some La Liga team statistics.
- Early-season position histories that excluded teams yet to play.
- Chance-creation linking and the statistical inputs drawn by multiple cards.

A merged report records reconciliation improving from 39/69 to 69/69 matches after correcting duplicate team mappings. This is reported release evidence rather than a new database audit performed for this report.

**Product significance:** team pages explain style, chance creation, pressing, discipline, and season development rather than simply reproducing the table.

**Evidence:** [Team analytics rebuild, PR #236](https://github.com/ARNAV2684/Flickstat/pull/236).

## 5. Match-analysis product

Match pages bring together:

- Scores and key-event timelines.
- Goals, own goals, substitutions, and cards.
- Shot maps and expected-goals comparisons.
- Territory and momentum visualizations.
- Formations and lineups.
- Passing networks.
- Heatmaps.
- Attacking-flank breakdowns.
- Player-performance scatter plots.
- Match previews and available highlights.

### Difficult match-state handling

The release history includes work for:

- Extra time.
- Penalty shootouts.
- Own-goal attribution.
- Unmapped player names.
- Staff bookings.
- Correct interpretation of event phases and final scores.

**Product significance:** a match becomes an explorable analytical story rather than a scoreline.

**Evidence:** [Match-page implementation](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/match/%5Bslug%5D/page.tsx).

## 6. World Cup 2026 product

The World Cup effort covered the tournament lifecycle rather than only a landing page.

### Tournament structure

- 48 teams.
- 12 groups.
- A full 104-fixture schedule.
- Group standings.
- Knockout progression and bracket linkage.
- Zoomable/pannable bracket interfaces.

### Profiles and historical context

- Nation pages.
- Player profiles.
- Historical tournament records.
- Legends and trophy cabinets.
- Tournament-wide player comparisons and statistics.

### Before, during, and after matches

- Pre-match lineups and context.
- Live scores and clocks.
- Live incidents and statistics.
- Momentum and ball-position visualization.
- Post-match analysis.
- Extra-time and shootout handling.
- Post-final presentation and retained coverage code; World Cup page routes are disabled at this snapshot.

**Product significance:** the platform supported pre-tournament discovery, live engagement, and post-tournament exploration.

**Evidence:** [Tournament structure, PR #57](https://github.com/ARNAV2684/Flickstat/pull/57), [Live coverage, PR #70](https://github.com/ARNAV2684/Flickstat/pull/70), [Ball visualization, PR #111](https://github.com/ARNAV2684/Flickstat/pull/111).

## 7. Prediction game

The World Cup prediction product turns passive analytics into participation.

### User-facing capabilities

- Accounts and profiles.
- Predictions for possession.
- Shots-on-target predictions.
- Attacking-flank predictions.
- Shot-pattern predictions.
- Formation predictions.
- Passing-connection predictions.
- A banker mechanic that doubles one selected contribution.
- Overall, round, and match leaderboards.
- Personal prediction history.

### Technical capabilities

- Deterministic scoring functions comparing predictions against actual match data.
- Provider-data transforms into comparable prediction/actual payloads.
- Administrative controls for building actuals, releasing data, and scoring matches.

**Boundary:** a prediction game scored against real outcomes is not the same as a machine-learning system predicting those outcomes.

**Product significance:** the feature creates reasons to return and participate beyond reading a statistics page.

**Evidence:** [Prediction-game release, PR #66](https://github.com/ARNAV2684/Flickstat/pull/66), [Leaderboards and history, PR #97](https://github.com/ARNAV2684/Flickstat/pull/97).

## 8. Personalized fantasy-football tools

The fantasy product supports a recurring decision workflow around a manager's squad.

### Capabilities

- Linking an FPL manager/team ID.
- Visual starting XI and bench.
- Gameweek navigation.
- Points and rank movement.
- Transfers and chip information.
- Money in the bank.
- Deadline countdowns.
- Injury/availability flags.
- Squad signals.
- Player dossiers.
- Replacement candidates in affordable and stretch-budget bands.
- Fantasy-oriented player comparisons.
- A signed-out showcase using real components and data.

### Design and implementation details

- Personalized manager information is session-aware.
- Empty, unavailable, invalid-manager, and pre-deadline states are distinguished rather than collapsed into a generic error.
- Deadline timestamps are stored as timestamps; countdowns run in the viewer's timezone.
- Player availability signals are shared across pitch cards, deadline strips, and dossier suggestions.
- Tooltips support keyboard focus and tap as well as hover.

### Work not yet counted as shipped

PR #248, concerning fantasy replacement-data delivery and in-memory sorting/reveal behavior, remained open at the snapshot. It is not counted as a completed release.

**Evidence:** [Fantasy components](https://github.com/ARNAV2684/Flickstat/tree/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy), [Recent fantasy release, PR #246](https://github.com/ARNAV2684/Flickstat/pull/246), [Open optimization, PR #248](https://github.com/ARNAV2684/Flickstat/pull/248).

## 9. Personalization, usability, sharing, and distribution

Supporting capabilities include:

- Google sign-in.
- Email magic-link sign-in.
- Favorite-team and favorite-competition onboarding.
- A homepage that respects the user's preferred competition.
- Player-to-player comparison flows.
- Search and recent searches.
- Responsive desktop and mobile layouts.
- System-aware light and dark styling; retained manual-toggle code is not mounted.
- Installable PWA support.
- Downloadable visualization cards.
- Card-specific share links.
- Social-preview images.
- SEO metadata, structured data, sitemaps, and semantic content.
- Advertising groundwork and a privacy page.

**Boundary:** advertising integration groundwork does not establish approval, active monetization, or revenue.

**Evidence:** [Link-first sharing, PR #229](https://github.com/ARNAV2684/Flickstat/pull/229), [PWA improvements, PR #159](https://github.com/ARNAV2684/Flickstat/pull/159), [SEO work, PR #166](https://github.com/ARNAV2684/Flickstat/pull/166).

---

## 10. End-to-end data-platform architecture

### Providers

The implementation combines the following sources, depending on the competition and feature:

- Transfermarkt.
- WhoScored.
- Understat.
- TheSportsDB.
- BSD.
- Fantasy Premier League.

### Architectural layers

1. **Raw provider layer:** preserves provider-specific records and rich payloads.
2. **Canonical identity layer:** establishes consistent players, teams, and matches.
3. **Bridges and aliases:** connect provider IDs and names to canonical records.
4. **Derived analytics:** computes statistics, spatial summaries, percentiles, and analytical caches.
5. **Read layer:** exposes product-facing queries and database RPCs.
6. **Frontend:** renders profiles, hubs, visualizations, and personalized tools.

### Why this matters

Combining providers is not simply a UI exercise. Providers disagree about names, IDs, match references, coordinate systems, and data coverage. The identity and reconciliation work is a core technical asset.

**Evidence:** [Backend architecture and historical context](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/CLAUDE.md).

## 11. Identity resolution and data quality

Implemented work addresses:

- Accents and transliterations.
- Hyphenated names.
- Nicknames and manual aliases.
- Same-name players.
- Date-of-birth and club-context matching.
- Collision-safe player URLs.
- Duplicate canonical records.
- Transfers and stale squad memberships.
- Cross-provider fixture matching.
- Incorrect same-name photographs.
- Incomplete matches and partial scrape payloads.
- Pitch-coordinate orientation.
- Pass-receiver inference.
- Chance-to-shot linking.

**Technical significance:** the project has repeatedly improved the correctness of its data, not only increased data volume.

**Evidence:** [Resolver implementation](https://github.com/ARNAV2684/Flickstat/tree/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver), [Matching corrections, PR #200](https://github.com/ARNAV2684/Flickstat/pull/200).

## 12. Historical data-scale checkpoints

These numbers are documented checkpoints in repository material, not fresh counts from the production database.

| Dataset | Documented checkpoint |
|---|---:|
| EPL WhoScored match coverage | 380 matches |
| EPL WhoScored events | 471,884 |
| World Cup player ingestion | 1,320 players across 48 squads |
| World Cup WhoScored matching | 1,277 players; 96.7% |
| FPL identity bridge | 621/652 players; 95.2% |
| FPL clubs mapped | 20/20 |
| FPL fixtures mapped | 380/380 |
| SQL migration files in inspected repository | 168 |

Repository notes report zero wrong matches at certain validation checkpoints. Those statements should not be generalized into a permanent, independently audited zero-error guarantee.

**Evidence:** [Backend checkpoint documentation](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/CLAUDE.md).

## 13. Measured database optimization achievements

Merged engineering reports document the following improvements:

| Operation | Before | After |
|---|---:|---:|
| Season player scatter | 5,264 ms | 56 ms |
| Top scorers | 213 ms | 28 ms |
| Team analytics | Approximately 1,074 ms rebuild | 6 ms cached read |
| League-position history | 230 ms | 14 ms |
| Scraper resume lookup | 9.1 seconds | 1 ms |

### Techniques used

- Primary-key joins instead of repeatedly evaluated display views.
- Materialized common-table expressions.
- Targeted indexes.
- Precomputed analytical data.
- Removal of unnecessary cache rebuilds and expiry behavior.
- Query-result equivalence checks in reported releases.

**Boundary:** these are reported query measurements. They are not page-load benchmarks or guarantees that every route runs at those speeds.

**Evidence:** [Query optimization, PR #221](https://github.com/ARNAV2684/Flickstat/pull/221), [Team analytics, PR #236](https://github.com/ARNAV2684/Flickstat/pull/236), [Resume lookup, PR #240](https://github.com/ARNAV2684/Flickstat/pull/240).

## 14. Frontend stack and rendering architecture

### Main technologies

- Next.js 16 App Router.
- React 19.
- TypeScript.
- Tailwind CSS 4.
- Supabase/Postgres.
- Python data ingestion and enrichment.
- Vercel deployment, analytics, and delivery infrastructure.

### Rendering and caching design

- Server-rendered components.
- Streaming and Suspense boundaries.
- Function-level caching.
- Tagged cache entries.
- Pipeline-triggered revalidation.
- Bake-on-demand archival pages.
- Protection against caching database-error fallbacks as permanent empty results.
- Separation of shared analytics caches and session-dependent personalized data.
- Responsive visualization implementations.
- Image optimization.

**Technical significance:** the application accounts for data freshness, computation cost, archival content, and user-specific reads rather than applying one rendering strategy indiscriminately.

**Evidence:** [Frontend configuration](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/next.config.ts).

## 15. Live delivery and automated ingestion

### Live infrastructure built

- Python WebSocket relay for tournament feeds.
- Automatic discovery of relevant live matches.
- Snapshot storage.
- Post-match enrichment.
- Separate fast/live and slower analytical paths.
- Later migration of browser live widgets to short-lived, CDN-cacheable polling to reduce per-viewer database connections.

### Automation built

- Independent EPL and La Liga workflows.
- Daily FPL ingestion.
- Separate weekly FPL historical sweeps.
- Retry handling.
- Resume protection.
- Backfills and repair scripts.
- Dry-run behavior.
- Concurrency controls.

**Boundary:** workflow definitions were inspected. The current operation of every external scheduler and relay host was not verified.

**Evidence:** [Workflow definitions](https://github.com/ARNAV2684/Flickstat/tree/2aeca73c67948dd832c51ab3e027469747d43c22/.github/workflows), [Live-delivery hardening, PR #238](https://github.com/ARNAV2684/Flickstat/pull/238).

## 16. Production hardening and engineering process

Implemented controls include:

- Server-only Supabase client/key usage instead of exposing database-client access in browser bundles.
- Restricted access to raw and bulk data tables.
- Row-level security and controlled RPC access.
- Session-aware private routes.
- Administrative checks.
- API rate limiting.
- Bot/header filtering.
- Clickjacking restrictions.
- Protected revalidation endpoints.
- Pull-request type checking and builds.
- Backend regression tests around resolution, resilience, and resume cutoffs.
- Analytics and Speed Insights integration.

GitHub search returned **241 merged pull requests numbered #1–#245**, alongside four closed-unmerged entries. A broader November 15 search returned 243 merged PRs because it also included #246 and #247; that broader count is not the numerical cutoff count.

**Boundary:** implementation evidence is not a security certification, and repository documentation does not independently establish the live state of every dashboard-managed control.

**Evidence:** [Security work, PR #238](https://github.com/ARNAV2684/Flickstat/pull/238), [CI workflow](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/.github/workflows/ci.yml), [Merged PR history](https://github.com/ARNAV2684/Flickstat/pulls?q=is%3Apr+is%3Amerged).

## 17. Completed versus unfinished work

| Item | Snapshot status |
|---|---|
| Main analytics and fantasy tools | Supported by source/release evidence; not every flow independently tested |
| Tournament product and prediction game | Historically built and retained; World Cup page routes disabled at the cutoff |
| Production website | Deployment reported READY |
| Production deployment date | November 8, 2026 |
| Next.js security upgrade #247 | Merged November 11. *Updated through #258*: production deploy canceled, so not live (§54) |
| Fantasy optimization PR #248 | *Updated through #258*: merged November 16; production deploy canceled, so not live (§54) |
| Longitudinal FPL manager dataset | Schema work exists; ingestion identified as follow-up |
| Manager-dataset migration state | Release notes describe applied and outstanding migrations; not freshly audited against the database |
| Advertising | Groundwork exists; revenue and approval not verified |
| AI/ML prediction model | Not established by inspected implementation |
| Additional major leagues | Do not claim coverage beyond verified implementations |

**Production deployment:** https://vercel.com/arug2004-gmailcoms-projects/flickstat/AvXfKeYPyiiect3wYmBDfnxopSmK

---

# Part II — Measured Traffic, Caching, Images, Compute, and Regions

## 18. Reporting windows and measurement method

### Lifetime analytics

- Starting point: April 11, 2026, when the project was created and the retrieved analytics series begins.
- Ending point: November 15, 2026, partial current day.
- Source: Vercel Web Analytics count and aggregate API responses.
- Country retrieval required two non-overlapping filtered requests because one result is capped at 100 groups.
- The 121 country/territory rows reconcile exactly to **13,209 visitors and 36,918 page views**.

### Recent production infrastructure

- Window: October 16–November 15, 2026, partial current day.
- Source: `vercel metrics` production-filtered queries.
- Returned query bounds were rounded to time/calendar buckets. A rounded end bound after the snapshot does not imply future observations.
- Separate requests can differ by a few events because live traffic continues arriving.

### Exceptions

- Firewall figures are project-wide across all environments because the source does not support the same environment filter.
- Build and configured resource figures describe the inspected production deployment.
- Historical backend-scale and SQL-performance claims come from repository/release evidence, not these infrastructure queries.

## 19. Visitor totals and global reach

| Metric | Result |
|---|---:|
| Lifetime analytics visitors | **13,209** |
| Lifetime page views | **36,918** |
| Countries/territories reached | **121** |
| Page views per reported visitor | **2.79** |
| Recent-period analytics visitors | **6,713** |
| Recent-period page views | **9,621** |
| Recent-period countries/territories | **84** |

### What a visitor means

Vercel Web Analytics identifies visitors using an anonymized hash that resets daily. It does not establish a permanent cross-day identity.

Consequently:

- 13,209 is a reported analytics visitor total.
- It is not 13,209 registered accounts.
- It is not proof of 13,209 different people over the lifetime of the project.
- A returning person may count again on another day.
- These figures are not a verified human-only audience count.

**Sources:** [Visitor definitions](https://vercel.com/docs/analytics), [FlickStat Analytics](https://vercel.com/arug2004-gmailcoms-projects/flickstat/analytics).

## 20. Lifetime country distribution

| Country | Visitors | Page views |
|---|---:|---:|
| China | 6,096 | 6,979 |
| India | 2,194 | 15,845 |
| United States | 1,660 | 3,480 |
| Singapore | 899 | 1,611 |
| United Kingdom | 414 | 1,855 |
| Brazil | 125 | 277 |
| Germany | 104 | 272 |
| Spain | 102 | 1,111 |
| Indonesia | 89 | 262 |
| Canada | 85 | 1,001 |

### Audience-quality interpretation

- China represents approximately **46.2%** of lifetime analytics visitors.
- China represents approximately **79.7%** of recent-period analytics visitors.
- This concentration deserves investigation alongside device, referrer, route, and security data.
- Geography alone does not prove bot activity.
- Broad visitor counts should not be described as verified genuine-user acquisition without additional analysis.

## 21. Monthly analytics

| Month in 2026 | Visitors | Page views |
|---|---:|---:|
| April | 765 | 4,920 |
| May | 362 | 1,798 |
| June | 705 | 5,663 |
| July | 1,475 | 7,631 |
| August | 1,677 | 3,423 |
| September | 988 | 2,621 |
| October | 1,777 | 4,050 |
| November, partial month | 5,460 | 6,812 |
| **Total** | **13,209** | **36,918** |

November is incomplete and should not be directly interpreted as a completed-month performance comparison. Visitor growth alone also does not establish stronger engagement or better traffic quality.

## 22. Devices

### Lifetime

| Device type | Visitors | Page views |
|---|---:|---:|
| Desktop | 10,053 | 19,583 |
| Mobile | 3,132 | 17,261 |
| Tablet | 21 | 65 |
| Unknown | 3 | 9 |

### Recent period

| Device type | Visitors |
|---|---:|
| Desktop | 6,186 |
| Mobile | 522 |
| Tablet | 4 |
| Unknown | 1 |

Desktop-heavy traffic should be interpreted alongside the substantial recent geographic concentration, not automatically taken as a product-market preference.

## 23. Referrers and content usage

### Selected lifetime referrers

| Referrer | Reported visitors | Page views |
|---|---:|---:|
| No referrer recorded | 12,284 | 34,727 |
| google.com | 629 | 824 |
| t.co | 258 | 291 |
| l.instagram.com | 193 | 217 |
| arnav.works | 70 | 84 |
| yandex.com | 58 | 66 |
| reddit.com | 53 | 61 |
| bing.com | 51 | 65 |
| chatgpt.com | 46 | 59 |

Visitor totals across referrers are not necessarily additive: one visitor may appear under multiple referrer groups. An absent referrer is not proof that the visitor typed the URL directly.

### Selected lifetime routes

| Route / product surface | Reported visitors | Page views |
|---|---:|---:|
| Homepage `/` | 3,665 | 9,104 |
| Club player profiles | 4,780 | 6,840 |
| World Cup player profiles | 3,145 | 5,234 |
| World Cup match pages | 1,289 | 2,951 |
| Club match pages | 1,940 | 2,907 |
| Search | 841 | 2,133 |
| World Cup nation pages | 754 | 1,407 |
| Club team pages | 578 | 1,275 |
| World Cup bracket | 305 | 517 |
| World Cup prediction pages | 208 | 346 |
| Club comparison pages | 162 | 333 |
| Fantasy landing page | 131 | 173 |
| Personalized fantasy team page | 84 | 136 |

These are page-usage counts, not completed predictions, connected fantasy teams, signups, or conversions. Visitor counts across routes overlap.

## 24. CDN traffic

| Metric | Recent production result |
|---|---:|
| CDN requests | **Approximately 621,100** |
| Fast Data Transfer, incoming plus outgoing | **13,869,257,732 bytes — 13.87 GB** |

The status-grouped query returned 621,116 requests; the subsequently aligned cache-result query returned 621,118. The small difference is consistent with queries running at different moments during an active reporting day.

CDN request totals include assets and APIs and must not be substituted for user or page-view counts.

## 25. CDN caching outcomes and rates

### Cache-result breakdown

| Outcome | Requests |
|---|---:|
| HIT | 381,682 |
| STALE | 55,912 |
| MISS | 59,633 |
| BYPASS | 15,758 |
| REVALIDATED | 14,228 |
| PRERENDER | 2,156 |
| No cache-result label | 91,749 |
| **Total for this query** | **621,118** |

### Explicitly defined rates

| Calculation | Formula | Result |
|---|---|---:|
| Strict HIT share of all requests | `HIT / all requests` | **61.45%** |
| HIT-or-STALE share of all requests | `(HIT + STALE) / all requests` | **70.45%** |
| HIT-versus-MISS ratio | `HIT / (HIT + MISS)` | **86.49%** |

### Recommended wording

> During the measured recent production window, 70.45% of CDN requests had HIT or STALE cache outcomes.

Do not quote 86.49% without explaining that it excludes stale, bypassed, revalidated, prerendered, and unlabeled requests. These are explicit calculations, not a claim that every Vercel dashboard uses the same denominator.

### Cache-state versus cache-result distinction

The telemetry also exposes a separate `cacheHitState` dimension. Its values are not identical to `cacheResult`; do not combine numerator values from one dimension with denominators from another. For consistency, the public-facing rates above all use `cacheResult`.

## 26. ISR operations and storage usage

The earlier request used “ASR”; this report interprets that as **ISR — Incremental Static Regeneration**. If a different acronym was intended, these numbers should not be relabeled to match it.

### Operation events

| ISR action | Count |
|---|---:|
| Write | 279,200 |
| Shield read | 120,135 |
| Ephemeral read | 117,479 |
| Unlabeled action | 26,483 |

### Storage usage

| Metric | Result |
|---|---:|
| Read units | 473,209 |
| Write units | 927,782 |
| Read bytes | 3,197,816,730 — 3.20 GB |
| Written bytes | 6,126,582,235 — 6.13 GB |

### Interpretation

- ISR units are measured in 8 KB increments.
- Units are not unique pages.
- Write events can include cached function/data work, not only full-page regeneration.
- Operation counts and unit totals should not be treated as interchangeable.
- 279,200 write events does not establish 279,200 distinct pages or full-page rebuilds.

**Source:** [ISR limits, pricing, and measurement definitions](https://vercel.com/docs/incremental-static-regeneration/limits-and-pricing).

## 27. Image optimization

| Metric | Result |
|---|---:|
| Image transformation records | 55,535 |
| Records identifying WebP output | 29,620 |
| Records without an output-format label | 25,915 |
| Source-image size total | 6,184,936,230 bytes — 6.18 GB |
| Optimized-image size total | 844,951,385 bytes — 844.95 MB |
| Source/output size difference | 5,339,984,845 bytes — 5.34 GB |
| Volume-weighted reduction | **86.34%** |
| Average per-record size reduction | **84.69%** |
| Transformation request duration, p75 | **1,033 ms — 1.03 seconds** |

### Response statuses

| Status | Records | Share |
|---|---:|---:|
| 304 Not Modified | 28,296 | 50.95% |
| 200 | 27,239 | 49.05% |

### Reduction formulas

Volume-weighted reduction:

```text
1 - (844,951,385 / 6,184,936,230) = 86.34%
```

The average per-record reduction differs because averaging individual percentages weights records differently from summing bytes first.

### Interpretation limits

- 55,535 records does not mean 55,535 unique source images.
- The source/output byte difference is not independently measured end-user bandwidth savings.
- Transformation duration is not cached-image delivery latency.
- Unlabeled formats should not be assumed to be WebP or failed requests.
- A 304 response indicates not-modified behavior, not a new full image download.

## 28. Function execution and performance

| Metric | Result |
|---|---:|
| Function invocations | **158,820** |
| Hot starts | 155,958 |
| Cold starts | 1,898 |
| Prewarmed starts | 964 |
| Cold-start share | **1.20%** |
| Invocation duration, p75 | **915.28 ms** |
| Total active CPU time | **26,103,963.71 ms — 7.25 CPU-hours** |
| Maximum observed function memory | **908 MB** |

### Function response statuses

| HTTP status | Invocations |
|---|---:|
| 200 | 158,706 |
| 404 | 67 |
| 500 | 25 |
| 307 | 22 |
| **Total** | **158,820** |

Function HTTP 500 share:

```text
25 / 158,820 × 100 = 0.0157%
```

### Interpretation limits

- p75 means the 75th percentile, not the mean.
- Function execution duration is not browser page-load duration.
- Hot/prewarmed/cold classification is not a statement that every hot invocation is fast.
- Active CPU-hours are not total elapsed request-hours.
- A low HTTP 500 share is not proof of zero functional defects or a measured uptime SLA.

## 29. CDN HTTP status breakdown

| HTTP status | Requests |
|---|---:|
| 200 | 503,131 |
| 429 | 89,269 |
| 304 | 19,816 |
| 404 | 5,944 |
| 403 | 1,170 |
| 307 | 1,120 |
| 206 | 281 |
| 499 | 191 |
| 202 | 171 |
| 308 | 13 |
| 400 | 6 |
| 421 | 2 |
| 500 | 1 |
| 502 | 1 |
| **Total** | **621,116** |

### Error-rate interpretation

- CDN 5xx responses: **2**.
- CDN 5xx share: approximately **0.00032%**.
- This is a response-status share, not independently monitored uptime.
- The 89,269 HTTP 429 responses can include security challenges and rate limiting; do not label all of them application outages.
- Function and CDN counters cover different event streams, so their error counts need not match.

## 30. Regions and infrastructure configuration

### Compute and deployment resources

| Resource | Verified result |
|---|---|
| Function execution region | Frankfurt, Germany (`fra1`) |
| Measured invocations in Frankfurt | 158,820; 100% of the measured invocation total |
| Production runtime | Node.js 24.x |
| Configured function memory | 2,048 MB |
| Configured function timeout | 300 seconds |
| Latest production build machine | 4 cores, 8 GB RAM |
| Build container duration | Approximately 59 seconds |
| Saved compressed build cache | Approximately 342 MB |
| Project root directory | `frontend` |
| Production aliases | `www.flickstat.com`, `flickstat.com`, project Vercel alias |

### Edge delivery distribution

| Edge region | Location | Requests |
|---|---|---:|
| sin1 | Singapore | 261,709 |
| iad1 | Washington, D.C., United States | 80,437 |
| lhr1 | London, United Kingdom | 54,715 |
| bom1 | Mumbai, India | 41,433 |
| cle1 | Cleveland, United States | 39,186 |
| sfo1 | San Francisco, United States | 35,363 |
| fra1 | Frankfurt, Germany | 27,376 |
| hnd1 | Tokyo, Japan | 16,015 |
| cdg1 | Paris, France | 14,654 |
| gru1 | São Paulo, Brazil | 12,044 |
| pdx1 | Portland, United States | 10,032 |
| arn1 | Stockholm, Sweden | 9,238 |
| hkg1 | Hong Kong | 7,751 |
| cpt1 | Cape Town, South Africa | 3,126 |
| yul1 | Montréal, Canada | 2,593 |
| icn1 | Seoul, South Korea | 2,355 |
| syd1 | Sydney, Australia | 1,823 |
| dub1 | Dublin, Ireland | 1,219 |
| kix1 | Osaka, Japan | 47 |
| **Total** | **19 regions** | **621,116** |

### Interpretation

Server computation was measured in Frankfurt; edge traffic was delivered through 19 regions. This does not mean the application ran its server functions in all 19 regions.

The database region was not independently verified and should not be inferred solely from the function location.

**Sources:** [Vercel region reference](https://vercel.com/docs/regions), [Production deployment](https://vercel.com/arug2004-gmailcoms-projects/flickstat/AvXfKeYPyiiect3wYmBDfnxopSmK).

## 31. Firewall activity

**Scope exception: project-wide, all environments.** The queried firewall metric does not support the same environment filter used for the production tables.

| Firewall action | Recorded events |
|---|---:|
| Allow | 493,659 |
| Challenge | 91,457 |
| Log | 32,984 |
| Deny | 21,774 |
| Challenge failed | 1,795 |
| Challenge solved | 1,214 |
| Bypass | 38 |

### Interpretation

- These are action events, not necessarily unique requests.
- They are not distinct attacker counts.
- Challenge-solved and challenge-failed events should not automatically be divided by all challenges to claim a definitive completion rate; event relationships and timing have not been reconciled.
- Security activity helps explain why request totals and genuine-user activity are different concepts.

## 32. Earlier dashboard snapshot

The project overview captured at arrival showed a different, shorter window:

| Dashboard metric | Captured value | Window |
|---|---:|---|
| Visitors | Approximately 2.8K | Displayed week |
| Visitor comparison | Down 13% | Dashboard comparison period |
| CDN requests | Approximately 4.4K | Six hours |
| Function invocations | Approximately 1.3K | Six hours |
| Displayed function errors | 0% | Six hours |
| Displayed timeouts | 0% | Six hours |
| Production deployment | Ready | Snapshot |

These values are not inconsistent with the larger recent/lifetime totals: they describe different windows and include dashboard rounding.

## 33. Metrics not established

| Requested or potentially useful metric | Status / reason |
|---|---|
| Registered accounts | Not queried from the authentication database |
| Lifetime-distinct human users | Not established by daily-reset anonymous analytics |
| LCP | Query required Speed Insights Plus |
| INP | Query required Speed Insights Plus |
| CLS | Query required Speed Insights Plus |
| FCP | Query required Speed Insights Plus |
| Browser TTFB | Query required Speed Insights Plus |
| Real Experience Score or equivalent summary | Not established |
| Bounce rate | Not established by the retrieved queries |
| User retention | Not established |
| Signup or feature conversion | Not established |
| Connected fantasy-manager total | Not established |
| Predictions submitted | Not established |
| Revenue | Not established |
| Database size and current row totals | Not freshly queried |
| Database region | Not independently verified |
| Independently monitored uptime | Not established |

The Speed Insights limitation was a subscription requirement returned by the metric service. No subscription purchase or billing change was made.

---

# Part III — Responsible Summary and Reusable Claims

## 34. Defensible project summary

> FlickStat is a production football analytics platform combining multi-provider data ingestion, canonical player/team/match resolution, advanced spatial visualizations, role-based statistical grades, World Cup live coverage, a prediction game, and personalized fantasy tools. Since April 11, 2026, its analytics recorded 36,918 page views and 13,209 daily-reset visitor identifiers across 121 countries and territories. In the recent measured production window, it handled approximately 621,100 CDN requests and 158,820 function invocations, with 70.45% of requests showing HIT or STALE cache outcomes and an 86.34% volume-weighted reduction in measured image sizes.

## 35. Short achievement bullets

- Built a multi-competition football analytics product covering Premier League, La Liga, World Cup 2026, and a Champions League knockout archive.
- Engineered a canonical identity layer reconciling player, team, and match records across multiple providers.
- Delivered interactive shot maps, heatmaps, pass networks, defensive maps, radar charts, pressing analysis, and tactical match views.
- Created explainable role-specific Flickstat Grades across eight club-football roles.
- Built a complete World Cup product spanning 48 teams, 12 groups, 104 scheduled fixtures, live coverage, and post-match analysis.
- Added a tactical prediction game with scoring, banker weighting, leaderboards, and player history.
- Built personalized fantasy-squad analysis, dossiers, deadline/availability signals, and replacement candidates.
- Recorded 36,918 lifetime page views across 121 countries and territories, with explicit caveats about anonymous visitor measurement and traffic quality.
- Measured recent production delivery at approximately 621,100 CDN requests, 158,820 function invocations, and a 1.20% cold-start share.
- Achieved an 86.34% volume-weighted source-to-optimized image size reduction in measured transformation data.

## 36. Claims to avoid

Do not claim:

- “13,209 registered users.”
- “13,209 lifetime-unique human users.”
- “86.49% of all requests were cache hits” without explaining the excluded outcomes.
- “5.34 GB of verified end-user bandwidth saved.”
- “99.99968% uptime” derived from CDN response statuses.
- “AI-powered predictions” based solely on deterministic grading or prediction-game scoring.
- “All major European leagues covered.”
- “Every merged PR is a separate feature.”
- “Every change on `main` is live in production.”
- “All database migrations are confirmed applied.”
- “The longitudinal FPL manager dataset is fully populated.”
- “Advertising is generating revenue.”

---

## References and evidence

### Project and implementation

- Website: https://www.flickstat.com
- Repository: https://github.com/ARNAV2684/Flickstat
- Analytics: https://vercel.com/arug2004-gmailcoms-projects/flickstat/analytics
- Production deployment: https://vercel.com/arug2004-gmailcoms-projects/flickstat/AvXfKeYPyiiect3wYmBDfnxopSmK
- Backend architecture: https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/CLAUDE.md
- Role-based grading: https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/utils/grades-club.ts
- Frontend configuration: https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/next.config.ts
- Automated workflows: https://github.com/ARNAV2684/Flickstat/tree/2aeca73c67948dd832c51ab3e027469747d43c22/.github/workflows
- Multi-competition release: https://github.com/ARNAV2684/Flickstat/pull/180
- Team analytics rebuild: https://github.com/ARNAV2684/Flickstat/pull/236
- Query optimization: https://github.com/ARNAV2684/Flickstat/pull/221
- Pipeline optimization: https://github.com/ARNAV2684/Flickstat/pull/240
- Security hardening: https://github.com/ARNAV2684/Flickstat/pull/238
- Fantasy release: https://github.com/ARNAV2684/Flickstat/pull/246
- Open fantasy optimization: https://github.com/ARNAV2684/Flickstat/pull/248

### Metric definitions

- Web Analytics and visitor identity: https://vercel.com/docs/analytics
- Analytics CLI queries: https://vercel.com/docs/analytics/accessing-metrics-with-vercel-cli
- Analytics count endpoint: https://vercel.com/docs/rest-api/web-analytics/counts-page-views
- Analytics aggregate endpoint: https://vercel.com/docs/rest-api/web-analytics/aggregates-page-views
- ISR measurement and units: https://vercel.com/docs/incremental-static-regeneration/limits-and-pricing
- Region codes and locations: https://vercel.com/docs/regions

### Companion evidence export

The separately generated `FlickStat-technical-metrics-2026-11-15.zip` contains raw query responses, CSV metric summaries, all 121 country/territory entries, and monthly, device, referrer, and route breakdowns.

---

*This is an evidence-backed snapshot, not a security audit, financial audit, production database audit, or guarantee of future performance. Decimal GB/MB units are used for displayed byte totals unless stated otherwise.*


---

# Part IV — Expanded Historical Audit Through PR #245

## 37. Audit scope, cutoff, and completeness

This expansion reviews the repository at the merge revision for [PR #245](https://github.com/ARNAV2684/Flickstat/pull/245):

```text
2aeca73c67948dd832c51ab3e027469747d43c22
Merged: November 8, 2026, 06:39:55 UTC
```

### What was recovered

- Full reachable Git history at the selected revision, not just a shallow checkout.
- All PR numbers **#1–#245**, including closed-without-merge entries, empty/overlapping work, and work not represented by a reachable merge commit.
- The substantial initial implementation that predates PR #1.
- Product route families, actual route gating, query modules, visualization models, backend modules, migrations, scheduled workflows, media ingestion, design-system implementation, and operational repair scripts.
- Historical commit subjects within each recovered PR merge to unpack generic titles such as “Vedant/fpl wiring.”
- The original November 15 production/analytics metrics, retained as a separately dated snapshot.

### What “complete” means here

This is a **source-and-history inventory of recoverable work**, with an entry for every PR number in the requested range and structural inventories of the repository. It is not a guarantee that every implementation line, private conversation, abandoned local branch, external dashboard change, provider account, or historical database mutation can be reconstructed. Current database contents, external scheduler execution, and every rendered user flow were not independently retested.

### Numbering versus actual code inclusion

- GitHub search reported **241 merged PRs and 4 closed-unmerged PRs among #1–#245**.
- The four closed-unmerged entries are **#23, #44, #74, and #139**. Their existence is preserved in the ledger, but they are not treated as shipped work.
- PR numbers are not chronological merge order. **PR #246 merged at 06:39:33 UTC, before #245 at 06:39:55 UTC.**
- The `vedant/fpl-data-modelling` branch was also merged into the PR #244 branch; its changes are visible in the selected #245 code tree. This report labels those capabilities as **present in the #245 snapshot / overlapping #246 work**, not an extra numerically in-scope PR.
- GitHub reports #36, #102, #121, and #122 as merged, but their individual merge commits are not found in this revision's reachable history. Their metadata is recorded without inventing a reachable commit or independent net contribution.
- PR #247's later Next.js upgrade and open PR #248 are outside the requested implementation cutoff.

### Evidence levels

| Label | Meaning |
|---|---|
| Source-confirmed | Implementation inspected at the pinned revision |
| History-confirmed | Git history and/or GitHub PR metadata establish the change |
| Recorded measurement | A measured result documented in a past release, not rerun here |
| Live telemetry snapshot | November 15 API/CLI measurement retained in Part II |
| Retained but disabled | Code exists, but routing or mounting disables the user-facing feature |
| Schema/design only | Data structures or plans exist; a complete data flow is not established |
| Unverified externally | Depends on database state, provider service, hosting, or dashboard configuration not checked here |

## 38. Corrections and important availability distinctions

### World Cup is historically built, currently page-disabled at this revision

`frontend/proxy.ts` rewrites `/worldcup` and every `/worldcup/*` path to a nonexistent internal path with **HTTP 404 and `Cache-Control: no-store`**. Therefore:

- World Cup hubs, profiles, live widgets, predictions, and bracket code are genuine historical achievements.
- Their retained source must **not** be described as an enabled, browsable World Cup archive at this cutoff.
- The `/api/wc/*` implementations remain separately in the source; the page-prefix gate alone does not prove those API paths are disabled.
- The sitemap still enumerates World Cup paths. This is a source-visible inconsistency, not proof that the pages remain available.
- Lifetime World Cup page views remain valid historical usage evidence; they do not establish current route availability.

### Light/dark implementation versus a visible switch

- Light and dark styling and a system-aware `ThemeProvider` are implemented.
- The theme-toggle component and animated toggle exist.
- No mounting of `ThemeToggle` was found outside its own component family; the product brief also says the switch is not currently rendered.
- Correct claim: **system-aware light/dark support, with retained toggle implementation**, not a verified visible manual theme control.

### Installed package versus integrated security control

`botid` 1.5.12 is installed, but the source search found no corresponding initialization/check usage outside the dependency declaration. Do not claim a functioning BotID integration simply because the package is present.

### PWA versus full offline app

The service worker precaches icons/logo and uses network-first behavior. It deliberately does not cache HTML, API payloads, or statistics for offline use. FlickStat is an installable web app, not a fully offline football-data application or a native iOS/Android app.

### More narrowly bounded personalization

The favourite competition drives the homepage. The favourite club is collected and stored, but source comments state that it is not yet consumed elsewhere. Do not claim extensive club-personalized recommendations from the preference field alone.

### Statistical visualizations are not player-tracking telemetry

Maps and positional summaries derive from provider events, not continuous optical/GPS tracking. The goalkeeper save view uses lateral event coordinates and deterministic vertical scatter because true shot height is not supplied by that input. Its vertical dot placement must not be represented as measured save height.

**Evidence:** pinned `frontend/proxy.ts`, `frontend/app/layout.tsx`, `frontend/components/layout/theme-toggle.tsx`, `frontend/public/sw.js`, `frontend/components/player/gk-save-map.tsx`.

## 39. Work already present before the PR series

The initial commit, `78aab4ba6d04dc61d47fa9c397477246cbf5a8f3`, is dated April 11, 2026. Its Git stat records **158 files and 38,382 inserted lines**. This includes documentation and lockfile content and is not a measure of original executable-code volume.

The baseline already contained significant product and engineering work:

- Project structure separating Next.js frontend and Python backend.
- Canonical football identities and provider-facing schema/context.
- Landing/feed components and player profiles.
- Player, team, match, and search foundations.
- Advanced visualization groundwork and derived-stat utilities.
- Python scrapers/resolvers/enrichment and backend operating documentation.
- Design, system architecture, URL/slug conventions, and visualization lessons.

PR #1 is therefore the start of the tracked PR series, **not the start of the project**. Direct commits outside PR merges also include Google Search Console verification and changes later reverted or reintroduced through PRs.

## 40. Detailed league hub and navigation recovery

### League hub sections

The club hub composes independently queried/streamed sections:

1. Brand hero and rotating measured league facts.
2. Shared league selection.
3. Weekly top performers.
4. Recent results and upcoming fixtures.
5. League standings and last-five form.
6. Position/role grade leaders and season tier lists.
7. Golden Boot race.
8. xG performance table.
9. Season-wide player scatter.
10. Featured in-depth match.
11. Trending video rail.

### Weekly awards

The product includes five themed awards:

- Attacking King.
- Creative King.
- Dribble King.
- Save King.
- Defensive King.

Later work scoped the leaders to a true gameweek rather than an eight-day rolling interval. Mobile-specific TopperMost components and responsive layouts were added for compact presentation. A weekly award is a product-specific ranking, not an official league award.

### Scatter and league tables

- Selectable scatter axes.
- Per-90 toggle.
- Minimum-minutes control.
- Season/competition scoping.
- One-row-per-player fixes to prevent repeated identities in the same scatter.
- Sortable xG-oriented tables.
- Combined standings and recent form.
- Stable canonical team IDs returned by fixture/result queries so form joins do not depend on provider spelling.

### Root-owned league switching

The league switcher was redesigned as one shared control, replacing per-section filters:

- State lives in a root `HubChromeProvider`.
- The route still identifies which data is on screen.
- Optimistic selection is separated from the route league to avoid labeling old numbers with the newly selected league.
- Switching uses race guards to avoid stale navigation winning.
- Desktop switcher docks into a header chip.
- Mobile uses a hide/show league pill.
- Section anchors restore the reader to the equivalent section after a league change.
- DOM operations are scoped to the registered active root because Next.js Activity can retain hidden page instances.
- A Lottie loader supports the switching state; the player is preloaded when idle.

### Navigation

- Mobile: Home, Search, Matches, Fantasy.
- Desktop: Home, Matches, Fantasy plus a search pill.
- Keyboard search: Ctrl+K / Command+K.
- Shared navigation definitions prevent desktop/mobile destinations drifting.
- Older tournament-specific navigation labels were retired as club coverage returned.

**Evidence:** PRs #17, #178, #195, #199, #203, #234, #239, #242; `frontend/lib/home/*`; `frontend/lib/constants/nav.ts`.

## 41. Visualization engineering and analytical definitions

### Rendering choices

- Canvas handles dense heatmap/raster work.
- SVG handles crisp pitch lines, markers, pass arrows, and annotations.
- Density rendering uses fixed internal resolution rather than layout-derived dimensions that can cause resize feedback loops.
- Blurred heatmaps are clipped at pitch boundaries.
- Density normalization uses robust percentile ceilings/square-root compression rather than letting one extreme cell wash out the rest.
- Full-pitch geometry is based on 105:68 proportions where applicable.
- Provider coordinate conventions are transformed explicitly; cross-provider shot mirroring was corrected in PR #205.
- Distinct models handle mobile and desktop pass/shot-map interactions.
- Touch-oriented detail bars avoid finger-obscured floating tooltips.
- Pinch-zoom and scroll-fade helpers support exploration on small screens.
- Pass-network labels use bounding-box overlap detection and grouped displacement rather than relying only on node-distance thresholds.

### Pass analysis

- Successful/regular passes, progressive passes, key passes, and corner views have differentiated treatments.
- All-pass views emphasize a hierarchy rather than drawing every arrow with equal weight.
- Receiver identity is inferred at ingestion and returned to the pass-map consumer.
- Geometric pass information is computed from event coordinates, not treated as an opaque provider field.
- Client filtering is used when it only hides/shows existing events; server aggregation is used when the data shape changes.

### Defensive and goalkeeper views

- Defensive-event families include tackles, interceptions, recoveries, aerials, and clearances.
- Shape and filled/hollow treatment distinguish types and outcomes.
- Position/volume gating avoids presenting inappropriate maps for every player.
- Goalkeeper reporting includes saves, claims, sweeping, pickups, punches, smothers, recoveries, and clearances where supplied.
- Goalkeeper save-location visuals are not measured three-dimensional shot trajectories; see the limitation in section 38.

### Derived player numbers

Implementation includes goals/90, assists/90, xG per shot, shot accuracy, conversion, non-penalty xG difference, minutes per goal, headed-shot summaries, penalties, and direct-free-kick goals. These are derived arithmetic over available provider data, not independently observed measurements.

### Momentum methodology

A shared five-minute-bucket model weights events as follows:

| Event | Weight |
|---|---:|
| Goal | 5 |
| Saved/on-target shot | 3 |
| Other shot | 1.5 |
| Key pass | 2 |
| Take-on | 1 |
| Red card | 3 |
| Yellow card | 1 |
| Substitution | 0.5 |

The match Momentum Tide and World Cup bar presentation share this helper. The output is an authored event-weighted index, **not a measured probability of winning, possession share, or territory tracking feed**.

**Evidence:** `frontend/visualization.md`, `frontend/lib/utils/momentum-buckets.ts`, `frontend/lib/utils/stats.ts`, PRs #21, #35, #38, #110, #165, #205, #228, #231, #232, #235.

## 42. Grading: exact weighting and eligibility controls

### Shared aspect composition

| Aspect | Weighted percentile inputs |
|---|---|
| Finishing | Goals 45%, npxG 35%, shots 20% |
| Creativity | Assists 35%, xA 35%, key passes 30% |
| Progression | Progressive passes 55%, take-ons 45% |
| Distribution, outfield | Pass accuracy 50%, passes 30%, progressive passes 20% |
| Defending | Tackles 25%, interceptions 25%, clearances 20%, recoveries 15%, aerials 15% |
| GK shot-stopping | Save-volume percentile 100% |
| GK command | Claims 50%, aerials 50% |
| GK sweeping | Sweeper actions 50%, recoveries 50% |
| GK distribution | Pass accuracy 50%, passes 25%, progressive passes 25% |

Weights are normalized over inputs that have data in the shared averaging helper. A weighted blend of percentiles is **not automatically itself a percentile rank** of the final composite score.

### Club overall weights

| Role | Finishing | Creativity | Progression | Distribution | Defending |
|---|---:|---:|---:|---:|---:|
| Centre-back | 8% | 4% | 12% | 26% | 50% |
| Full-back | 6% | 26% | 24% | 16% | 28% |
| Defensive midfielder | 2% | 12% | 20% | 30% | 36% |
| Central midfielder | 8% | 22% | 24% | 26% | 20% |
| Attacking midfielder | 24% | 36% | 22% | 12% | 6% |
| Winger | 28% | 30% | 28% | 8% | 6% |
| Striker | 58% | 20% | 8% | 6% | 8% |

Goalkeepers use shot-stopping 50%, command 20%, sweeping 15%, distribution 15%.

### Display tiers

| Tier | Threshold |
|---|---:|
| Elite | 90 or above |
| Excellent | 78–89 |
| Strong | 62–77 |
| Solid | 45–61 |
| Developing | Below 45 |

### Eligibility and small samples

The club percentile minutes floor is computed per competition-season:

```text
floor = clamp(50% of the leading player's minutes, 180, 900)
minimum qualifying peer pool = 20
```

This avoids both early-season empty screens caused by a permanent 900-minute threshold and misleading percentiles from very small samples. A league's goalkeeper pool can sit just below the peer threshold; withholding a number is intentional.

Additional historical work includes World Cup shrinkage, within-position ranking, role pools, league-median radar overlays, and consistent eligibility across grade/profile/comparison surfaces.

**Evidence:** PRs #112, #132, #176, #179, #182, #210; migrations 0030, 0053, 0071, 0113, 0115, 0120; `frontend/lib/utils/grades-club.ts`.

## 43. Team analytics: recovered detail and correctness work

### Fixtures and standings

- Home/away and result/upcoming filters.
- Fixture cards with local kickoff times.
- Canonical-ID-based joins for recent form.
- Expandable fixture details backed by a purpose-built query.
- Season-scoped standings and comparison data.
- Corrected ranking that carries unplayed clubs forward rather than ranking only clubs that have already played.

### Season trajectory

Trajectory models count the club's own games in date order. After a postponement, “after seven games” need not mean league gameweek seven. The implementation distinguishes that labeling issue instead of inventing a matchday identity.

### Chance creation

- Key passes are connected to the first same-team shot within the next four event positions and the same/following minute.
- A documented La Liga checkpoint matched **1,317/1,325 key passes to shots: 99.4%**.
- The shooter bridge then connected **1,300/1,317 shots to Understat: 98.7%**.
- The reported end-to-end linkage was **98.1% of key passes** at that checkpoint.
- The bridge carries xG and situation, supporting open-play/set-piece views.
- Unmatched situations remain unknown rather than being guessed into a category.
- Six pitch channels and five depth bands support zone/dot exploration.
- Deep-origin chances are retained rather than silently dropped outside a half-pitch crop.

### Goal timing

- Individual goal events include scorer, opponent, minute, period, and match navigation.
- Period is used to distinguish stoppage-time events from superficially similar numeric minutes.
- Own goals are credited to the benefiting side.
- Reported validation reconciled 69/69 La Liga and 50/50 Premier League matches at one 2026/27 checkpoint.

### Pressing and Foul DNA

- Press height asks where defensive work happens.
- PPDA asks how many opponent build-up passes occur per defensive intervention.
- The two are deliberately shown together because they can disagree meaningfully.
- Opponent passes use the build-up-zone definition; defensive events use the corresponding attacking-half threshold.
- Foul attribution was corrected after establishing that WhoScored records offender and fouled-player rows separately; the offender is the `Unsuccessful` foul record in this feed.
- Club PPDA was corrected after counting suffered fouls had made it roughly 25–30% too low in documented examples.
- Source notes explicitly leave corresponding World Cup foul/PPDA cleanup for a later pass; do not imply the club correction automatically fixed every archived metric.

### Additional reported performance

The pressing-board migration records a **2.3-second → 107-ms** query improvement by aggregating events once before joining small per-match/team results. This is historical measurement, not a newly executed benchmark.

**Evidence:** PR #236; migrations 0135–0142; `frontend/components/team/*-model.ts`.

## 44. World Cup and UCL historical engineering detail

### Isolated competition flows

- Club canonical data, World Cup `wc_` data, and the UCL `raw_bsd_*` archive are intentionally separated.
- World Cup identity has independent player/team/match bridges and aliases.
- UCL's narrow semifinal/final coverage does not imply complete Champions League season coverage.
- UCL imagery enrichment uses a season-specific storage bucket and treats the three non-PL semifinal clubs separately from existing Arsenal imagery.

### Historical/legend dataset

History records include nation tournament finishes, player World Cup journeys, legend flags, and trophy cabinets. Commit history records **338 team-history rows across 44 historically participating nations** and **129 player-history rows for 48 legends** at the relevant seed checkpoint. These are historical seed counts, not a current database audit.

### Knockout progression

- Qualified teams replace bracket slot labels when resolved.
- Best-third-place qualification supports the eight third-place teams entering the Round of 32.
- Backend resolution advances knockout winners and maintains BSD match bridges.
- Extra-time scores and shootout outcomes are handled separately; shootout tallies are not added to football match scores.
- Follow-up fixes addressed one-cycle advancement lag and stale winner badges.

### Live relay

The relay is an outbound long-running WebSocket client, not a provider POST webhook or a Vercel-hosted persistent socket server.

- Event snapshots, incidents, odds, and live ball/situation frames.
- Tournament-match-ID gating to prevent unrelated feed matches polluting canonical live tables.
- Raw capture for debugging/replay and latest-only display snapshots.
- Auto-discovery of live/upcoming tournament matches.
- Reconnection, keepalive, and authoritative-clock refresh behavior.
- Pre-kickoff confirmed-lineup capture.
- Systemd and Docker deployment artifacts.
- Standalone hosting is required; current host uptime was not inspected.

### Client delivery evolution

Earlier releases used Supabase Realtime subscriptions. Later hardening routes reads through server APIs with shared CDN windows:

| Route/data | Shared cache window |
|---|---:|
| WC score/goals/odds snapshot requests | 5 seconds |
| WC requests including ball state | 2 seconds |
| WC confirmed lineup route | 30 seconds, with 60-second stale allowance |

Client polling pauses in hidden tabs, resumes immediately on visibility, and clears old data when the requested match changes.

### External analytical exports

Python/mplsoccer tools produce styled passing-network and player-heatmap PNGs. The work includes typography/layout, color handling, label spreading, and legends. The commit history refers to an external analyst collaboration; that is not evidence of paid revenue or an independently verified commercial partnership.

**Evidence:** PRs #41, #56, #69–#72, #83, #95, #111, #114, #116, #119, #125–#128, #140–#141, #144, #153–#154.

## 45. Prediction game: exact mechanics and data integrity

### Scoring dimensions

| Dimension | Implemented scoring approach |
|---|---|
| Possession | `100 - absolute home-share error`, clamped to 0–100 |
| Shots on target | Per-team `max(0, 100 - 12 × absolute error)`, then average |
| Attacking flanks | Similarity of left/centre/right percentage distributions using half the L1 distance |
| Shot map | Attacking half divided into a 4×3 grid; compare shot-zone distributions |
| Formation | Exact shape = 100; same first/defensive-line number = 50; otherwise 0; average teams |
| Passing links | Fraction of predicted unordered player pairs present in actual top connections |

- Per-dimension raw scores remain 0–100.
- Banker doubles a chosen dimension's contribution to the total, not its displayed raw accuracy.
- Missing actuals can be skipped rather than invented.
- Both-empty shot patterns and empty predicted pass-link sides have explicit handling.

### Database integrity

- One entry per user/match.
- One item per entry/dimension.
- User-owned writes enforced through RLS.
- Kickoff-lock trigger rejects late prediction writes, in addition to UI timing.
- Lineup-dependent dimensions open near kickoff once confirmed lineup data is available.
- Admin-only actual-building and score-release actions use server-only administrative access.
- One-tap scoring resolves provider IDs from canonical match identity rather than requiring manual IDs.
- Releasing again recomputes from current actuals.
- Leaderboard fan-out and policy-shadowing errors were corrected in early migrations.

### Tactical CV and recognition

The account/statistics implementation includes specialist titles:

- Clinical Eye.
- Tempo Reader.
- Flank Hawk.
- Shot Reader.
- Link Reader.
- Shape Caller.
- “Called It ×n” recognition.

These are historical prediction-game achievements; public World Cup prediction pages are disabled at the selected cutoff.

**Evidence:** PRs #66, #75–#78, #86, #97; `frontend/lib/scoring/index.ts`; migrations 0001–0007, 0023, 0024, 0031.

## 46. Fantasy: recovered backend, data history, UX, and limitations

### Provider-service layers

The Python fantasy package separates:

1. URL/endpoints construction.
2. HTTP client, retry, delay, timeout, and error handling.
3. Services for bootstrap, fixtures, leagues, live data, manager data, picks, and player history.
4. A master re-export surface for callers.

The frontend has corresponding FPL fetch/service/type layers for the manager experience. The existence of backend mini-league wrappers does not mean a mini-league dashboard is shipped.

### Stable identity across season rollover

- Player identity keys use FPL's stable `code`, not season-reassigned `id`.
- Club codes and per-season IDs are handled separately.
- FPL IDs are bridged to canonical players/teams/matches.
- FPL's Opta-related code is not assumed to equal WhoScored's player ID.
- Unmatched FPL players are reported and can remain unlinked rather than creating invented canonical identities.

### Snapshot versus history storage

- Latest player state stores current prices, ownership, news, and availability.
- `fpl_price_changes` records discrete price moves.
- `fpl_status_changes` records discrete availability/news changes.
- `fpl_player_daily` records continuous daily player snapshots.
- Historical player endpoints supply per-fixture/gameweek detail and past-season records.
- Price and ownership history cannot be reconstructed from an overwritten latest snapshot if collection was missed.
- Per-fixture history can catch up retrospectively, so its cadence is separated from the daily change log.

### Squad analysis

- Team ID or team URL connection flow.
- Own-squad XI, bench, captain/vice, and active chip context.
- Team value, money in the bank, points, ranks, transfers, and gameweek summaries.
- Live points joined against the manager's picks.
- Five distinct response states, including unavailable versus unknown-manager versus not-locked.
- Formation-driven player placement.
- Fixture strips and explanations of venue/difficulty.
- Desktop dossier panels and mobile sheets/drawers, including swipe-down handling.
- Browser selection state kept out of shared URLs to avoid selecting another manager's player implicitly.

### Dossier dimensions

- Availability, minutes, starts, and minutes per start.
- Returns, form, bonus, BPS, and points per game.
- Price and ownership changes/trends.
- Next-five fixture outlook.
- Position-aware goalkeeper, defence, midfield, and attacking numbers.
- xG, xA, xGI, and per-90 rates where available.
- Defensive-contribution context.
- Penalty, free-kick, and corner order.
- Links to the richer canonical football-analysis profile.

### Transfer replacement mechanics

- Affordable and stretch candidate bands.
- Stretch settings of **£0.1m, £0.2m, and £0.5m**, with **£0.2m default**.
- Position/budget candidate filtering.
- Sortable data and **20-row request pages** in the selected revision.
- Candidate fixture strips and trend mini-charts.
- Existing squad exclusions.
- Actual outgoing sale value is not fully known from public data; current price is an estimate and can overstate the sale value of a player whose price rose.
- The later proposal to deliver full bands and sort/reveal entirely in memory belongs to open PR #248, not this cutoff.

### Player profile and comparison integration

- Current FPL price, ownership, form, points, availability, fixtures, and history on eligible club profiles.
- Defensive-contribution and past-season panels.
- FPL head-to-head band when both compared players have relevant FPL coverage.
- Position-aware fixture/context interpretation rather than assuming one fixture is equally favorable for every role.

### Overlapping #246 work visible in the #245 snapshot

- Season-aware keys for raw events, fixtures, and per-fixture player history.
- Manager-gameweek dataset structures.
- Deadline strip and squad signals.
- Previous-overall-rank context.
- Animated live score figure with reduced-motion behavior.
- Chip-rail and tooltip/accessibility refinements.
- `profiles.pwa_installed` schema field.

### Dataset foundation is not a completed historical ingestion product

Manager dataset work includes memberships/cohorts, per-gameweek squad arrays, transfers, season summaries, standings, deadline snapshots, and ingest/failure records. Design measurements compare compact arrays, BRIN indexing, and insert-only writes. These are schema/design achievements; the documents identify the longitudinal weekly ingestion writer as follow-up work. The PWA-installed profile field likewise lacks verified client write wiring at this snapshot.

**Evidence:** PRs #207, #209, #211, #213–#214, #219–#220, #222, #226–#227, #230, #244; overlapping #246; `backend/fantasy/*`; `frontend/lib/fpl/*`; `frontend/components/fantasy/*`.

## 47. Accounts, search, prompting, and user-data boundaries

### Authentication

- Google OAuth button and email magic-link UI.
- Shared action supports an Apple provider type, but the Apple button was removed; do not claim Apple sign-in is available.
- PKCE code and token-hash callback paths.
- Canonical-host handling prevents apex/www cookie mismatch.
- Same-origin relative `next` destinations avoid arbitrary external redirects.
- Bare/failed callbacks redirect cleanly instead of throwing an unhandled exchange failure.
- Auth refresh is not rate-limited as a normal page request.
- Per-render memoization avoids repeated user/profile reads within one render pass.

### Profiles and onboarding

- Required favorite competition, optional favorite club.
- Username editing with lowercase/number/underscore validation and uniqueness handling.
- Profile, avatar, account navigation, sign-out, and historical tactical CV.
- Favorite competition controls the root hub without forcing an extra redirect round trip.

### Search

- Typo-tolerant matching using `pg_trgm`, `unaccent`, and word similarity.
- Prefix and substring matches rank ahead of fuzzier candidates.
- GIN trigram indexes support normalized-name lookups.
- Server search API bounds query length to **3–60 characters**.
- Search responses are CDN-shareable for **300 seconds**, with a **600-second stale allowance**.
- Desktop keyboard palette includes Suggested and Recent views.
- Signed-out recents use localStorage.
- Signed-in recents use a user-private `search_recents` table through server actions.
- Local anonymous history is not silently merged into an account on sign-in.
- Recent-list failures do not prevent navigation.

### Sign-in prompt / conversion experiment

- Shared browser state tracks page navigation and dismissal.
- Implemented threshold constant is **5 counted page views**; an older code comment describes a sixth-view trigger, so the source contains a documentation inconsistency.
- After a dismissal, **10 views within a rolling 3-minute window** can reshow it.
- A **4-hour quiet period** resets the earlier skip state.
- Auth/account/admin/dev flows are excluded.
- SVG/floodlight artwork and five standalone HTML artwork prototypes are retained.
- This is a dismissible browser-side nudge, **not enforceable anti-scraping protection or a verified conversion improvement**.

**Evidence:** PRs #66–#67, #75, #160, #195, #233, #244; `frontend/lib/login-prompt/rules.ts`; `frontend/components/search/*`; `login-art-preview/*`.

## 48. Sharing, media ingestion, SEO, and distribution recovery

### Link-first and image-sharing engineering

- Addressable cards use `?v=<card-id>` rather than hash scrolling that can run before streamed content arrives.
- The arrival helper waits for the card and indicates it with an accent ring.
- Native share is attempted before any awaited work to preserve iOS user-gesture permission.
- Link fallback chain: native share → clipboard → manual copy prompt.
- Image exports clone the visualization off-screen, leaving the live page unchanged.
- Photos/badges are inlined to avoid cross-origin canvas issues.
- Native select controls are replaced in the export clone to avoid platform-specific white boxes.
- Exports use **3× pixel ratio**, **420-pixel minimum capture width**, context headers, and a domain watermark.
- Image sharing falls back to PNG download where appropriate.
- Player, match, team, and comparison OG routes generate **1200×630** previews.
- Python/mplsoccer exports complement browser-generated share images.

### YouTube media ingestion

- Two Supabase Edge Functions cover club and World Cup media ingestion.
- Whitelisted official channels are resolved to upload playlists.
- Metadata is fetched in batches.
- Titles are parsed across multiple score/title formats.
- Clips are classified into highlights, interviews, behind-the-scenes, shorts, and other categories.
- Non-first-team/youth/women/reserve content and member-only markers have filtering logic.
- Match attribution uses canonical aliases, teams, scores where present, and date windows; ambiguous cases are logged/skipped rather than guessed.
- Team-media links and ingest logs support rails, match highlights, and team media tabs.
- World Cup ingestion adds tournament timing and nation attribution constraints.
- The existence of a video record does not guarantee that an embed remains playable later.

### SEO and discovery

- Metadata bases and canonical URLs.
- Player/team/match/comparison previews.
- Google verification and corrected favicon assets.
- JSON-LD/structured content and semantic tables.
- A registry-driven sitemap and `robots.txt`.
- `llms.txt` for machine-readable project context.
- Private/personal fantasy surfaces marked noindex.
- A documented distinction between football statistical evidence and marketing claims.

### Advertising and contact

- AdSense script/verification groundwork and `ads.txt`.
- Privacy page.
- Contact dialog and mailto workflow; this is not a verified backend contact-ticket system.
- Data-issue reporting affordances.
- No verified ad revenue, advertising approval, campaign conversion, or paid subscription model.

### Distribution inconsistencies retained in the source

Root layout metadata still refers to the World Cup while the root page describes club coverage, and the sitemap lists disabled World Cup routes. Source review records these inconsistencies rather than asserting every discovery surface is synchronized.

**Evidence:** PRs #5–#6, #8–#9, #28–#32, #48, #50, #108, #145, #162, #164, #166, #229; Supabase media functions; sharing and metadata implementations.

## 49. PWA, design system, accessibility, and retained experiments

### PWA

- Manifest and app icons.
- Platform-specific install guidance.
- Early capture of `beforeinstallprompt` before React hydration.
- One-tap installation where the browser provides a prompt.
- Standalone detection.
- Dismissal remembered for **30 days**.
- Production service-worker registration and development cleanup behavior.
- Network-first policy that avoids serving stale statistical pages as offline content.

### Design system

- Electric-coral brand accent, warm dark/light page surfaces.
- League-scoped color tokens and theme-aware aliases.
- Team colors used for context and chart marks, with luminance/contrast adjustments.
- Consolidated grey and orange scales and Tailwind utility rules.
- Numeric/monospaced presentation and tabular figures.
- Current layout imports Geist, Geist Mono, and Outfit; the prose brand guide emphasizes Geist/Geist Mono, so the implementation is the stronger source for actual imports.
- Glass cards, visual hierarchy, pitch styles, iconography, and chart-state conventions.

### Interaction and accessibility work

- Responsive mobile/desktop layouts and chart-specific variants.
- Keyboard search and focus treatments.
- Tap/focus/hover tooltips in fantasy panels.
- Reduced-motion paths in multiple interactive components.
- Mobile sheet gestures, overlay dismissal, Escape behavior, body/scroll locking.
- Skeletons using real component frames and dedicated empty/error states.
- Contextual legends instead of color-only unexplained encodings.

### Boundaries and retained experiments

- Custom-cursor code exists but is commented out in the root layout.
- Theme-toggle code exists but is not mounted.
- The `/fpl` route includes a split-flap/marketing-style component; its existence should not be mistaken for a second full fantasy application.
- `/dev/overlay-harness` is a development surface, not a public product promise.
- HTML login-art prototypes are design artifacts, not separate deployed product features.
- The viewport sets `maximumScale: 1`; the report does not claim full accessibility conformance.
- Local reduced-motion support is not a complete accessibility audit.

**Evidence:** PRs #14–#15, #25, #28, #138, #142, #149, #159, #168, #189, #192, #232, #234, #237, #239, #244.

## 50. Data operations, resilience, and the PR #245 finish line

### Full ingestion order

The master pipeline supports:

1. Transfermarkt identities/squads.
2. WhoScored profiles.
3. WhoScored match events.
4. Understat profiles/matches/shots.
5. Team resolution.
6. Player resolution.
7. Duplicate cleanup.
8. Manual nickname merges.
9. Match resolution.
10. Imagery enrichment.

### Daily dependency order

- WhoScored totals and events.
- Understat totals and shots.
- Lineups.
- Player resolution.
- Match resolution.
- Cache refresh and site revalidation.

Lineups were moved before resolution so a first-seen player can receive a name in the same run rather than waiting another day.

### Recovery and correctness mechanisms

- A **14-day lookback** protects against older gaps being stranded behind a newer successful match.
- Rejected partial-match files are invalidated so the same bad cached response is not reused forever.
- Completion checks reject in-progress event feeds.
- Per-competition and season filtering protects resume lookups and data selection.
- Retry helper: **3 attempts**, **60-second timeout**, and **10/20-second waits** between attempts.
- Full and daily modes, selective steps, dry runs, and stats modes.
- Transfermarkt squad-only refresh.
- Provider bio-attempt timestamps to distinguish unattempted versus unavailable fields.
- Repair/backfill scripts for kickoff times, partial matches, stale team labels, and duplicate mappings.
- UTC kickoff timestamps and local presentation, with attention to provider timezone conversion.

### PR #245: runtime reproducibility and graceful provider degradation

The final requested PR resolved three distinct problems:

1. **Runner-image drift:** pin the club pipeline to Ubuntu 24.04 after `ubuntu-latest` moved to an unsupported image for the pinned Playwright version.
2. **Database refresh timeout:** set `service_role` to **60 seconds** while keeping public-key timeout at **8 seconds**. A reported radar refresh took **8.68 seconds** against the former eight-second limit, with an event table around **851,000 rows** at that checkpoint.
3. **Understat outage isolation:** daily Understat steps can fail without preventing lineups, canonical resolution, cache refresh, and site revalidation. The run still exits with failure so missing xG is visible; WhoScored failures remain fatal because it is the master source.

The PR reports **nine passing resilience tests**. This is a historical test result, not a fresh execution in this report.

### Scheduled workflows

- One reusable club pipeline, with separate EPL and La Liga entry workflows.
- Per-league concurrency groups to avoid one league's retrigger evicting the other's queued work.
- Browser/system dependency caching and WARP setup for relevant provider access.
- Daily FPL and separate weekly historical collection.
- Fast WC live workflow and slower WC analysis workflow.
- Archived WC browser workflows were not all updated to the new runner pin; PR #245 explicitly notes that they could encounter the same compatibility issue if triggered again.

### Verification limits

No data pipeline was triggered, no database writes were performed, and no production settings were changed for this report. All 79 Python files were structurally parsed for the inventory. **The backend tests were not rerun: pytest was not installed in the sandbox.** A source inventory is not a passing build/test certificate.

**Evidence:** PRs #7, #12, #19–#20, #22, #24, #26–#27, #37, #133, #140, #173, #175, #177, #196, #198, #201–#202, #204, #208, #215–#218, #240, #245.

## 51. Security controls: exact implementation and honest limits

### Server/database boundary

- Browser-facing reads moved behind fixed server APIs/actions.
- Server-only client module prevents accidental client-bundle imports.
- Bulk/raw-table SELECT access revoked from public roles for listed tables.
- Raw-reading RPCs use controlled owner execution where needed, with pinned search paths.
- Public write grants revoked broadly, then narrowly regranted to user-owned prediction, profile, and recent-search operations.
- RLS continues to constrain user-owned rows.
- Administrative service access remains server-only.
- Existing raw keys still require operational rotation if needed; repository text is not proof of rotation.

### Bounded public read routes

| Route | Bounding/caching behavior |
|---|---|
| `/api/search` | 3–60 character query; fixed result shapes; 300-second shared cache |
| `/api/matches` | Year 2000–2100, month 1–12, bounded competition-code syntax; 600-second shared cache and 1,800-second stale allowance |
| `/api/wc/lineup` | Match number 1–104; fixed RPC lookup |
| `/api/wc/live` | UUID validation, at most two matches, allowlisted parts; fixed queries |
| `/api/revalidate` | Server secret validation and allowlisted coarse/prefixed cache tags |

### Anti-abuse layers

- API-only in-memory rate limiter: **300 requests/minute/IP per instance**.
- It is not a globally consistent distributed limiter across every instance.
- Header-based routing mitigations reject missing/empty or known scripting user-agent patterns, with specific exceptions.
- Search-engine impersonation checks use reverse DNS and forward confirmation for supported engines.
- Confirmed verdicts are cached per instance; transient DNS errors get a short retry path and HTTP 503 rather than silently allowing an unverifiable crawler.
- Search/social/AI discovery exceptions are deliberate; they are not equivalent to verified identities for every exempted user agent.
- Hidden `/stats-export` honeypot logs requests and returns 404/noindex. Persistent IP blocking depends on a separate firewall rule; that rule's presence was not independently verified here.
- CSP frame-ancestor restrictions allow the app and selected portfolio origins, while restricting other framing.
- Browser-side login prompts are not treated as security controls.
- Installed BotID package alone is not counted as an active integration.

### Observed versus inferred abuse

Historical documents describe crawler investigations and several traffic-quality estimates. Those are dated, context-specific observations, not a current bot percentage. The fresh Part II counts show substantial security activity and concentrated traffic, but do not establish a precise current human/bot split.

**Evidence:** PRs #75–#76, #101–#103, #185, #187, #238, #244; `frontend/proxy.ts`, `frontend/lib/bot-guard.ts`, migration 0143.

## 52. Database engineering, migration coverage, and remaining uncertainty

### Main schema domains recovered

- Canonical club identities and provider bridges.
- Competition and season dimensions.
- Team participation and season-scoped display data.
- Raw player profiles, matches, lineups, shots, and events.
- Materialized radar/role/pressing/foul data and analytics caches.
- World Cup structure, identities, historical records, honours, live state, event capture, odds, and tournament-specific raw data.
- UCL archival raw tables and reader functions.
- Prediction entries/items/windows/actuals and profile statistics.
- Media channels, media items, team associations, and ingestion logs.
- FPL reference data, daily snapshots, discrete changes, per-fixture history, and past-season history.
- Profiles, favorites, linked manager IDs, and private search recents.
- Manager-dataset cohorts/memberships, gameweek facts, transfers, standings, and ingest audit structures.

### Engineering techniques

- Composite keys for competition/season safety.
- Stable provider identifiers separated from per-season IDs.
- Upsert/natural-key handling for repeated scrapes.
- Indexes scoped to real access patterns.
- Materialized views and explicit refresh paths.
- Split cache refreshes to avoid one monolithic statement timeout.
- Unique mapping constraints to prevent duplicated analytical joins.
- Guarded function-definition patches that fail if expected source patterns change.
- RLS, grants, SECURITY DEFINER/INVOKER choices, and search-path hardening.
- Compact manager squad arrays, BRIN indexing, and insert-only design to limit future volume and update churn.

### What the migration inventory does not prove

There are **168 migration files**, but this is not a count of production tables or proof all files were applied. The repository also contains a baseline `backend/db/schemas.sql` that is explicitly incomplete relative to historical live state. Number-prefix collisions exist, and database migration history can differ from filename numbering. Historical documents disagree about some intermediate application states. Therefore the report distinguishes source-defined schema from a current production schema audit.

### Remaining source-visible follow-ups

- Complete/verify longitudinal manager-dataset ingestion.
- Verify the coordinated FPL season-key migration and scraper rollout against the actual database.
- Wire or explicitly retire PWA-install tracking writes.
- Reconcile disabled World Cup routes with sitemap and residual metadata.
- Reassess archived World Cup foul/PPDA definitions before re-enabling them.
- Review archived browser workflow runner compatibility before reusing them.
- Decide whether unmounted toggle/cursor code and installed-only BotID should remain.
- Independently assess traffic quality and genuine-user conversion/retention.
- Obtain authorized database/auth counts for accounts, row volume, size, and database-region claims.

These are documented boundaries, not changes applied during this task.

---

# Part VI — Addendum: PRs #246–#258 (to November 22, 2026)

This part extends the report from the #245 cutoff to the merge of [PR #258](https://github.com/ARNAV2684/Flickstat/pull/258), commit `b7efd5f48084d85b7e8cb693d24c352dd789103e` (2026-11-22 01:57 UTC). Parts I–V describe the code at #245 and are left as they were, except where marked *Updated through #258*. **The telemetry in Part II is not refreshed.** It is still the November 15 snapshot.

## 53. Scope and numbering, #246–#258

| Item | Result |
|---|---|
| PR numbers in range | 13 (#246–#258) |
| Merged | **11**: #246, #247, #248, #249, #252, #253, #254, #255, #256, #257, #258 |
| Closed without merge | **1**: #250. Its commits still reached `main` through #253. |
| Unused number | **#251** (no PR or issue exists) |
| Merged PRs numbered #1–#258 | **252** (241 + 11) |
| Closed-unmerged #1–#258 | **5** (#23, #44, #74, #139, #250) |
| Lines changed `2aeca73`→`b7efd5f` | 149 files, +30,605 / −6,404 |
| Non-merge commits in range, by author | Vedant 61, Azeem 18, Claude 3, Arnav 2 |

### How the stacked PRs landed

- **#249 → #250 → #254** were opened as a stack.
- **#253** (Vedant) was stacked on #249 and #250 and merged first (01:39:43). That brought the BSD shots fallback, the season-totals rebuild (0155–0161) and its own work onto `main`.
- **#249** and **#252** merged two seconds later with almost nothing left to add. #249's own merge commit adds only 0158, and #252's content was already in #253.
- **#250** was closed without merge, but its commits are on `main` via #253.
- **#254** merged into #250's branch (`azeem/season-totals-from-our-data`), not into `main`. **#256** carried that branch to `main` with exactly #254's 26 files.
- **#253 and #254 both added a `0162` migration.** **#257** renamed the goalkeeper one to `0168`.

## 54. Production deployment status (important)

**Every production deployment after #245 was CANCELED by the Vercel Ignored Build Step.** The live site, www.flickstat.com, still serves the **#245 deployment** (`2aeca73`, `dpl_AvXfKeYPyiiect3wYmBDfnxopSmK`, READY).

| Commit on `main` | PR | Production deployment |
|---|---|---|
| `7b830ca` | #247 Next.js 16.4.6 security upgrade | CANCELED |
| `3899641` | #248 FPL optimizations | CANCELED |
| `ce4427f` | #255 dependency advisories | CANCELED |
| `fc49229` | #253 loader fixes / Save Map | CANCELED |
| `31c7800` | #256 match page revamp | CANCELED |
| `ddc1939` | #257 migration renumber | CANCELED |
| `b7efd5f` | #258 this report | CANCELED |

Consequences:

- **The Next.js security fix (#247) and the dependency fixes (#255) are merged but not live.** Production still runs Next.js 16.4.0.
- **The front-end work in #248 and #252–#256 has not shipped to users.** That covers the FPL replacement API, the match page revamp, the Save Map and the hub skeleton.
- **The database is ahead of the front end.** Per their PR descriptions, migrations 0155–0167 are already applied to production. The live #245 front end is therefore reading a database whose shot readers now go through `club_shots` (0157). Its season totals come from `mv_player_season_totals` (0159), and the public key can no longer run the cache refreshes (0161). Any 2026/27 shot or season-total numbers on the live site already come from the new data path, even though the new UI isn't deployed.
- The ignore command is set in the Vercel dashboard, not in `frontend/vercel.json`, and this report did not change it. **Find out why the build step is skipping before saying any #246–#258 feature is live.**

## 55. What #246–#258 added

### FPL data modelling and fantasy page (#246, #248, #252, #253)

- **Season key on raw FPL tables (0150_fpl_season_key).** FPL reuses event ids 1–38 and fixture ids 1–380 every season.
  - `raw_fpl_events`, `raw_fpl_fixtures` and `raw_fpl_element_history` are now keyed with `season_start_year`, so 2027/28 can't silently overwrite 2026/27.
  - The column was added with `not null default 2026`, a metadata-only change, and the default was then dropped so a scraper that forgets the season fails loudly.
  - Five RPCs gain a season filter.
  - The scrapers stamp the season (`fpl.py` from GW1's deadline year, `fpl_history.py` from `raw_fpl_events`).
- **Manager-gameweek dataset (0151, 0152).** One row per manager per gameweek, with the squad as arrays (`pick_codes[1..15]`).
  - One row per pick measured **7.6× larger** at year-3 volume (3.3 GB vs 437 MB).
  - The tables are pipeline-only and locked away from the public key.
  - **The ingestion writer is still not built.**
- **`profiles.pwa_installed` (0153).** There's still no client write.
- **Replacement finder moved to an API route (#248).**
  - `GET /api/fantasy/player-replace` serves each band (affordable, stretch at £0.1/0.2/0.5m) whole. Sorting and "show more" (25-row batches) happen in the browser.
  - The route is session-scoped: the manager id is never taken from the request, and responses are `private, no-store`.
  - The manager's fifteen are removed in JS, so the RPC cache key stays shared across managers.
  - One RPC call instead of three for the affordable band.
  - **0154** adds the four "Suggested in" inputs (net transfers, form, last-3 points, next-3 fixture difficulty).
  - Unverified: the PR flags that payload size and first-load time were not measured.
- **New page `/fantasy/fpl-team-id`**, a guide to finding your FPL team ID.
- **Team page revamp (#252, #253):**
  - Pitch and band redesign.
  - Desktop rail sized to the pitch height (`FplMatchPitchHeight`).
  - "Pick a player" ghost-card empty state.
  - Face-cropped avatars with reason badges in "Worth a look first".
  - The mobile dossier sheet animates between half and full height (220 ms).
  - Term tips use FPL violet.
  - The bench sub-order label was removed on purpose (commented out).

### Shots: BSD fallback when Understat is down (#249, via #253)

- **Why.** Understat has served a holding page since early November. 41 finished Premier League and La Liga matches had no shot map, xG or shot rows.
- **0155** adds raw BSD league tables (service-role only, kept apart from the UCL `raw_bsd_*` archive).
- **0156** adds the **`club_shots`** view, which combines Understat shots with BSD shots in Understat's shape. A match uses BSD shots only while it has no Understat shots, so Understat wins when it returns.
- **0157** repoints **19 shot readers** to `club_shots` and adds `get_match_xg_totals` and `get_shots_by_lens_player_ids`.
- **0158**: an own goal is no longer counted as a shot on any surface.
- **Daily step 8** (`daily_bsd_fallback`) runs after the match resolver. It falls back straight away when Understat is down, or after two days if Understat is up but never published the match.
  - A 200 holding page now counts as "down". Before, the run could finish green with no shots.
- **Player linking** goes through WhoScored's lineup for the same match (team, shirt number, name), because BSD's dates of birth are unreliable.
- **Coordinates.** BSD's y axis is inverted relative to Understat's (`y = 1 − pos_y/100`). Own goals are flipped to the scorer's end with 0 xG.
- The UI labels BSD-sourced matches: "Shots and xG from BSD for this match".
- **Recorded measurements (#249):**
  - 664 shots checked against Understat on matches both providers cover.
  - Of 1,093 BSD shots, 1,065 have a WhoScored counterpart and 981 sit at the same spot. The mean lateral gap is 0.7% of the pitch.
  - All 41 scorelines reconcile from the shots.
  - 0157 output was identical for 558 Understat matches.

### Season totals rebuilt from our own data (#250's commits, via #253)

- **0159 `mv_player_season_totals`**, keyed on `lens_player_id`:
  - Seasons before 2026/27 keep Understat's totals.
  - 2026/27 is rebuilt from WhoScored events and lineups plus `club_shots`.
  - xGChain and xGBuildup stay Understat-only and frozen until it returns.
  - Repointed readers: season stats, scatter, top scorers, over/underperformers, percentile floors, `mv_player_radar` and `mv_player_role_radar`.
- **0160** de-duplicates Understat shots (Villarreal v Deportivo had 49 rows for 26 shots).
- **0161**: `refresh_percentile_floors()` refreshes the totals first, and the three cache refreshes are taken away from the public key.
- **Recorded agreement with Understat's own 2026/27 totals (910 players):**

  | Stat | Exact match |
  |---|---|
  | goals | 99.6% |
  | npg | 99.6% |
  | assists | 99.2% |
  | npxG | 98.2% |
  | yellow cards | 97.5% |
  | games | 96.8% |
  | key passes | 95.9% |

  - Minutes are within about 1%.
  - xA correlates at 0.988 and runs about 3% low.
  - The radar covers 420 players, up from 400.
  - All 307 scorers' season goals equal their shot-map goals.

### Match page revamp (#254, landed by #256)

- **Header (0162 `get_match_header`):**
  - Competition and matchweek, kickoff in the league's time zone, venue (TheSportsDB stadiums).
  - Positions and form, half-time score, scorers with photos.
  - Game-state strip and table-impact pills.
- **Key Events (0163):**
  - Filter chips, a match-flow strip and a minute-by-minute spine.
  - Events are placed by half, so first-half stoppage time is ordered correctly.
  - Penalty and own-goal notes.
- **Lineups (0164):**
  - Both XIs on one pitch: landscape on wide screens, portrait on phones.
  - Photos badged with goals, cards and subs, joined by WhoScored id.
- **Expected Goals:**
  - Headline xG and share, goals against xG on one scale, xG per shot, shots on target.
  - Own goals appear as "+1 OG".
- **How They Attacked** (0165 `club_match_flanks`) replaces Final Third Entries. It corrects the old RPC, which mirrored left and right for shots and counted every final-third pass as an attack.
  - Recorded check against hand-worked Barcelona numbers: 173/84/139/230 vs 172/83/139/230.
- **Zone Dominance** (0166 `club_match_zones`) replaces the team heatmaps.
  - Nine zones with keepers excluded.
  - Views for possession, ball-winning and touches.
  - Half and game-state filters.
- **Season Player Comparison on the home page** (0167 `club_player_season_actions`):
  - Progressive passes and carries, tackles plus interceptions, and shots.
  - Presets, totals or per 90, position and minutes filters.
- **Pipeline:** three new cache-refresh steps (`refresh_club_match_flanks`, `_zones`, `_player_season_actions`), all under the 60 s service_role budget.
- **Recorded check:** goals in the header, lineups and shots equal the score in all 219 played matches.

### Match Stats tab, Save Map, loading (#253)

- **Pass Network:**
  - One team at a time, with a min-passes filter scaled to the busiest pair.
  - Directional pairs merged into one, plus a side panel of strongest pairs and player detail.
  - Labels placed so they don't overlap, and a phone layout below 560 px.
- **Player Comparison scatter:**
  - Five presets, axis dropdowns over nine stats, and Both/Home/Away.
  - 700 ms animated transitions that respect reduced motion.
  - Player card with match ranks.
  - Photos on World Cup matches only. Club matches show initials, a listed follow-up.
- **Goalkeeper Save Map (0168 `get_goalkeeper_shots_faced`):**
  - Every on-target opponent shot taken while the keeper was on the pitch, with BSD xGOT where available.
  - Desktop, mobile and full views, shareable via `?v=savemap`.
  - It replaces the goal-frame card, which plotted only the keeper's own Save events.
- **Loading:**
  - `/` uses the same `HubSkeleton` as the competition hubs, with no spinner flash.
  - Recent searches load once per page instead of 4–6 identical server actions.
- **Player key stats:** the percentile now appears on click, not hover.

### Security and dependencies (#247, #255)

- **#247:** `next` 16.4.0 → **16.4.6** for a published advisory, with `experimental.agentUpgrade: "security"`. The build generated 67 static pages.
- **#255:**
  - `npm audit fix` updated undici, body-parser, qs, fast-uri, hono and ip-address.
  - Removed the unused **`@vercel/og`**, which pinned a vulnerable `sharp` and `satori`. The OG routes use `next/og`.
  - `npm audit`: **22 findings (7 high) → 4 moderate**. All 4 are dev-only `minimatch` under the shadcn CLI.
- **Neither is live in production** (§54).

### Housekeeping (#257, #258)

- **#257:** renamed the duplicate `0162_get_goalkeeper_shots_faced.sql` to `0168`. The file is idempotent (`create or replace` plus a grant), so it has no database impact.
- **#258:** added this report to `docs/`.

## 56. Repository footprint at `b7efd5f`

Counts use the same method at both commits. The component and test counts here use a broader file filter than Appendix A, so compare the two columns with each other, not with Appendix A.

| Inventory | At #245 `2aeca73` | At #258 `b7efd5f` |
|---|---:|---:|
| Tracked files | 850 | 911 |
| Reachable commits | 923 | 1,020 |
| SQL migration files | 168 | **183** (to 0168) |
| App Router `page.tsx` files | 33 | 34 (`/fantasy/fpl-team-id`) |
| API route families | — | adds `/api/fantasy/player-replace` |
| `.ts/.tsx` files under `components/` | 329 | 358 |
| Frontend query modules | 34 | 34 |
| Python files | 79 | 83 (`bsd_league.py`, `resolver_bsd.py`, `bsd_phase0_checks.py`, `test_bsd_fallback.py`) |
| `def test_` functions | 71 | 99 |
| Workflow files | 9 | 9 (`_pipeline-club.yml` now passes `BSD_API_TOKEN`, `BSD_FALLBACK_ENABLED`) |

## 57. Availability re-checked on `main` at #258

| Earlier correction (§38) | Still true at #258? |
|---|---|
| `/worldcup/*` rewritten to 404 in `proxy.ts` | **Yes** |
| `ThemeToggle` exists but is not mounted | **Yes** (referenced only by its own files) |
| `botid` installed but not wired | **Yes** (only `package.json`) |
| PWA is network-first, not offline | Unchanged |
| Favourite club collected but unused | Unchanged |

## 58. Updated follow-ups (supersedes §52's list where they overlap)

1. **Unblock production deploys.** Every build since #245 is skipped by the Ignored Build Step, including the security fixes (#247, #255).
2. **Check that the live #245 front end works against migrations 0155–0167**, which are already applied, until the new front end ships.
3. Measure the #248 per-band payload and first load against a real manager.
4. Club scatter photos: `get_match_player_stats` returns names only.
5. When Understat returns, confirm the backfill moves npxG and xA back to Understat's numbers, and that xGChain and xGBuildup resume.
6. Longitudinal FPL manager ingestion writer; `pwa_installed` client write.
7. Disabled World Cup routes still appear in the sitemap and metadata; WC PPDA definitions.
8. Archived WC workflows are not pinned to the new runner image.
9. Decide on the unmounted toggle and cursor and the unwired BotID.
10. Traffic quality (China concentration) and genuine-user conversion and retention.

## 59. Additional defensible claims (recorded release measurements, not re-run)

- Built an automatic provider fallback (Understat → BSD) behind one shot view, restoring shot maps and xG for 41 matches. Every one of those scorelines reconciles from its shots.
- Rebuilt 2026/27 season totals from first-party event data, matching Understat on goals for 99.6% of 910 players.
- Reworked the match page so that goals in the header, lineups and shots agree with the final score in all 219 played matches.

**Do not claim** any #246–#258 user-facing feature is live, or that production runs Next.js 16.4.6, until a production deployment of `main` is READY.

---

# Part V — Traceability Appendices

The appendices below are generated from the selected repository revision, Git history, GitHub PR metadata, and the already-retrieved telemetry snapshot. Commit titles describe developer intent and are paired with source inventories; they are not themselves proof that every described result still works in production.


## Appendix A — Repository footprint at the pinned revision

Counts below describe tracked source/history structure, not deployed database size, independently original code, or product quality.

| Inventory | Count |
|---|---:|
| Tracked files | 850 |
| Reachable commits, including merges | 923 |
| PR numbers accounted for | 245 |
| Merged PRs numbered through #245 | 241 |
| SQL migration files | 168 |
| Python files parsed | 79 |
| Backend test function definitions | 71 |
| App Router page files | 33 |
| Frontend query modules | 34 |
| GitHub workflow files | 9 |
| React component files under components/ | 311 |

**Test status:** source-level inventory and Python syntax parsing only. Backend test execution was not performed because pytest was absent. No frontend build, authenticated browser flow, pipeline run, or production database migration was executed for this report.

## Appendix B — Complete pull-request ledger, #1–#258

Each numbered PR appears once. Closed-unmerged entries are not shipped achievements. Nested commits and repeated fixes can overlap; commit/file counts are not additive feature counts. PRs that were later reverted or superseded are preserved as history, not claimed as simultaneously active behavior.

### PRs #1–#40

#### [PR #1 — Sprint 2.1: Static generation + caching + analytics](https://github.com/ARNAV2684/Flickstat/pull/1)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-12T20:12:59+05:30.
- **Recovered commit:** [`b73751659731`](https://github.com/ARNAV2684/Flickstat/commit/b737516597316a7d451e0ecf485610eadd334322).
- **Changed-path footprint:** 19 paths; .github: 1, docs: 1, frontend: 17.
- **Recovered non-merge change subjects:**
  - Add Vercel Analytics and Speed Insights
  - Fix homepage: remove dynamic rendering, hardcode week seed
  - Sprint 2.1: Enable static generation + function-level caching

#### [PR #2 — Frontend modifications: interactions, match context, UI polish, branding](https://github.com/ARNAV2684/Flickstat/pull/2)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T02:55:03+05:30.
- **Recovered commit:** [`cea8da8b6a33`](https://github.com/ARNAV2684/Flickstat/commit/cea8da8b6a33a8697b953c9fa89f281bf4fb7c75).
- **Changed-path footprint:** 32 paths; frontend: 32.
- **Recovered non-merge change subjects:**
  - Frontend modifications: interaction fixes, match context, UI polish, branding

#### [PR #3 — Minor: tidy metadata description](https://github.com/ARNAV2684/Flickstat/pull/3)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T03:29:54+05:30.
- **Recovered commit:** [`cde0b3759959`](https://github.com/ARNAV2684/Flickstat/commit/cde0b37599590aed372cbea93b4621de42278471).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Minor: tidy metadata description

#### [PR #4 — Fix favicon paths to match jpeg files](https://github.com/ARNAV2684/Flickstat/pull/4)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T03:48:24+05:30.
- **Recovered commit:** [`f1b3e8209d11`](https://github.com/ARNAV2684/Flickstat/commit/f1b3e8209d11ed86887abab726944d260eabd609).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Fix favicon paths to match jpeg file extensions

#### [PR #5 — Fix OG image not showing when sharing player links](https://github.com/ARNAV2684/Flickstat/pull/5)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T03:56:17+05:30.
- **Recovered commit:** [`914dc308fd45`](https://github.com/ARNAV2684/Flickstat/commit/914dc308fd45e3c27e42a30f8702ce874a7b0e31).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Fix OG image not showing when sharing — add metadataBase for absolute URLs

#### [PR #6 — Fix OG image 500 error on player share links](https://github.com/ARNAV2684/Flickstat/pull/6)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T04:09:07+05:30.
- **Recovered commit:** [`79f0b3edff1d`](https://github.com/ARNAV2684/Flickstat/commit/79f0b3edff1df8121c4773b7cc26ccae3216f69c).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - Fix OG image 500: switch to next/og, move metadataBase inside metadata object

#### [PR #7 — Fix daily pipeline: skip future fixtures, add lineups step](https://github.com/ARNAV2684/Flickstat/pull/7)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T15:21:34+05:30.
- **Recovered commit:** [`1afdab56b5d4`](https://github.com/ARNAV2684/Flickstat/commit/1afdab56b5d40b4f1a48d49d1d2ce8f0c693255e).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - Fix daily pipeline: skip future fixtures, robust cutoff detection, add lineups step

#### [PR #8 — Sprint 2.2: SEO, on-demand revalidation, reduced ISR writes](https://github.com/ARNAV2684/Flickstat/pull/8)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T15:30:58+05:30.
- **Recovered commit:** [`4c494444510e`](https://github.com/ARNAV2684/Flickstat/commit/4c494444510e0eebc9cba2f76bf3ba4b750f59ed).
- **Changed-path footprint:** 11 paths; backend: 1, frontend: 10.
- **Recovered non-merge change subjects:**
  - Sprint 2.2: SEO + on-demand revalidation + reduced ISR writes

#### [PR #9 — Sprint 2.3+2.4: Image optimization + hardening](https://github.com/ARNAV2684/Flickstat/pull/9)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T16:30:29+05:30.
- **Recovered commit:** [`420a09f59828`](https://github.com/ARNAV2684/Flickstat/commit/420a09f59828e71cc679ade4649cd5fb1de68afd).
- **Changed-path footprint:** 26 paths; frontend: 26.
- **Recovered non-merge change subjects:**
  - Sprint 2.3+2.4: Image optimization, search hardening, rate limiting

#### [PR #10 — Fix upcoming fixtures + auto-refresh DB caches in pipeline](https://github.com/ARNAV2684/Flickstat/pull/10)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-13T18:55:35+05:30.
- **Recovered commit:** [`2bb451955a33`](https://github.com/ARNAV2684/Flickstat/commit/2bb451955a33c23674cf14d29974d55526e16f07).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - Fix upcoming fixtures + auto-refresh materialized views after scraping

#### [PR #11 — Switch to on-demand revalidation, fix team tag](https://github.com/ARNAV2684/Flickstat/pull/11)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-14T02:18:54+05:30.
- **Recovered commit:** [`2d031d26eb76`](https://github.com/ARNAV2684/Flickstat/commit/2d031d26eb76954aa0fdb09a6fd624b9063c6daa).
- **Changed-path footprint:** 6 paths; backend: 1, frontend: 5.
- **Recovered non-merge change subjects:**
  - Switch to on-demand revalidation only + fix missing team tag

#### [PR #12 — Fix null crashes + scraper resume protection](https://github.com/ARNAV2684/Flickstat/pull/12)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-14T15:37:32+05:30.
- **Recovered commit:** [`22f8c80e2972`](https://github.com/ARNAV2684/Flickstat/commit/22f8c80e2972fbf58c11ab8feb6a349092ce8f37).
- **Changed-path footprint:** 8 paths; backend: 1, frontend: 7.
- **Recovered non-merge change subjects:**
  - Fix null crashes on match pages + improve scraper resume protection

#### [PR #13 — Frontend mods: per-match filters, scatter labels, sub icon, pipeline resolver](https://github.com/ARNAV2684/Flickstat/pull/13)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-14T23:26:50+05:30.
- **Recovered commit:** [`2163da44a413`](https://github.com/ARNAV2684/Flickstat/commit/2163da44a413424a8089797d0d0c17776aa9ca95).
- **Changed-path footprint:** 9 paths; backend: 1, frontend: 8.
- **Recovered non-merge change subjects:**
  - Frontend mods: per-match viz filters, scatter label nudging, sub icon cleanup, pipeline player resolver

#### [PR #14 — Desktop responsiveness across all pages](https://github.com/ARNAV2684/Flickstat/pull/14)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-15T00:05:31+05:30.
- **Recovered commit:** [`ad69151cba51`](https://github.com/ARNAV2684/Flickstat/commit/ad69151cba512fbef555ef9b912e77bc1683406c).
- **Changed-path footprint:** 25 paths; frontend: 25.
- **Recovered non-merge change subjects:**
  - Desktop responsiveness: widen containers, add desktop nav, and 2-col viz grids

#### [PR #15 — Add PWA support with install banner](https://github.com/ARNAV2684/Flickstat/pull/15)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-15T00:24:23+05:30.
- **Recovered commit:** [`70c982b84ca5`](https://github.com/ARNAV2684/Flickstat/commit/70c982b84ca5ab6f8ec28ec9520a2e7afba6a315).
- **Changed-path footprint:** 5 paths; frontend: 5.
- **Recovered non-merge change subjects:**
  - Add PWA support with install banner and service worker

#### [PR #16 — Fix pass map truncation + key pass filter + corner tab + dev SW](https://github.com/ARNAV2684/Flickstat/pull/16)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-17T19:51:40+05:30.
- **Recovered commit:** [`c9b37051b238`](https://github.com/ARNAV2684/Flickstat/commit/c9b37051b238fab206f8eb5da0f7dc51c4bffcee).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - Fix pass map truncation, key-pass filter, corner tab, and dev-mode SW

#### [PR #17 — Gameweek stat cards + landing polish + match/team/search tweaks](https://github.com/ARNAV2684/Flickstat/pull/17)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-18T02:08:09+05:30.
- **Recovered commit:** [`5d16b854db9a`](https://github.com/ARNAV2684/Flickstat/commit/5d16b854db9a41414674084bf04895c80f5fc996).
- **Changed-path footprint:** 19 paths; frontend: 19.
- **Recovered non-merge change subjects:**
  - Landing, match, team, search polish + gameweek stat cards

#### [PR #18 — GK radar uses GK peers; hide postponed fixtures](https://github.com/ARNAV2684/Flickstat/pull/18)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-18T15:03:10+05:30.
- **Recovered commit:** [`0568e3625ed8`](https://github.com/ARNAV2684/Flickstat/commit/0568e3625ed83bbdb7c95de8c3b0d1723468abe6).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Goalkeeper radar uses GK peers; hide postponed fixtures from upcoming

#### [PR #19 — Fix: Understat scraper skipping same-day late-kickoff matches](https://github.com/ARNAV2684/Flickstat/pull/19)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-19T12:25:49+05:30.
- **Recovered commit:** [`3b2c0ba41aff`](https://github.com/ARNAV2684/Flickstat/commit/3b2c0ba41aff67e8d80d3456d40f2559279f40d8).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Fix: Understat scraper skipping same-day late-kickoff matches

#### [PR #20 — Reject partial WhoScored matches scraped mid-game](https://github.com/ARNAV2684/Flickstat/pull/20)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-19T14:03:52+05:30.
- **Recovered commit:** [`dfe9b38209ae`](https://github.com/ARNAV2684/Flickstat/commit/dfe9b38209ae90fd9aa52ebe0e717bd6957142e3).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - Reject partial WhoScored matches scraped mid-game

#### [PR #21 — Pass-map prog layer + visibility, radar minutes floor, CB main zone](https://github.com/ARNAV2684/Flickstat/pull/21)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-19T19:04:42+05:30.
- **Recovered commit:** [`4b2ffd942e69`](https://github.com/ARNAV2684/Flickstat/commit/4b2ffd942e69c862061ce7e818cc51e822f68434).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - Pass-map prog layer + visibility, radar 900-min floor, CB main-zone fix

#### [PR #22 — Fix lineups scraper silently dropping same-day matches](https://github.com/ARNAV2684/Flickstat/pull/22)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-20T16:13:42+05:30.
- **Recovered commit:** [`40d6186b489b`](https://github.com/ARNAV2684/Flickstat/commit/40d6186b489b1ec6c50b7096add941ba6c0cf21e).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Fix lineups scraper silently dropping same-day matches

#### [PR #23 — Vedant/studio](https://github.com/ARNAV2684/Flickstat/pull/23)

- **Status:** Closed without merge.
- **Interpretation:** Studio proposal retained as PR history, not evidence of a shipped studio.

#### [PR #24 — Add scheduled pipeline workflow (externally-triggered)](https://github.com/ARNAV2684/Flickstat/pull/24)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-21T19:29:20+05:30.
- **Recovered commit:** [`75a678ff3e3b`](https://github.com/ARNAV2684/Flickstat/commit/75a678ff3e3b47bb0cf76e8fe5189d3aebfe01cf).
- **Changed-path footprint:** 2 paths; .github: 1, backend: 1.
- **Recovered non-merge change subjects:**
  - Add scheduled pipeline workflow for externally-triggered runs

#### [PR #25 — feat: UI fixes for team and match pages](https://github.com/ARNAV2684/Flickstat/pull/25)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-22T01:10:08+05:30.
- **Recovered commit:** [`5b1d0c70fe78`](https://github.com/ARNAV2684/Flickstat/commit/5b1d0c70fe789367e64584cf84b442fc07b1a9b3).
- **Changed-path footprint:** 9 paths; frontend: 9.
- **Recovered non-merge change subjects:**
  - feat: UI fixes for team and match pages

#### [PR #26 — Route scheduled pipeline through Cloudflare WARP](https://github.com/ARNAV2684/Flickstat/pull/26)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-22T12:02:37+05:30.
- **Recovered commit:** [`d4a1e67971db`](https://github.com/ARNAV2684/Flickstat/commit/d4a1e67971db0e8834974d07327741971b8f0e52).
- **Changed-path footprint:** 1 paths; .github: 1.
- **Recovered non-merge change subjects:**
  - Route scheduled pipeline through Cloudflare WARP

#### [PR #27 — Make US_HEADLESS env-driven so CI can run Understat headless](https://github.com/ARNAV2684/Flickstat/pull/27)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-22T12:27:56+05:30.
- **Recovered commit:** [`093dab6c77ed`](https://github.com/ARNAV2684/Flickstat/commit/093dab6c77ed738ddc64ea0e93f12b1e34d9147b).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Make US_HEADLESS env-driven for CI

#### [PR #28 — Fix data-card rankings, mobile layout, match-viz colours, SEO favicon](https://github.com/ARNAV2684/Flickstat/pull/28)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-22T18:48:53+05:30.
- **Recovered commit:** [`87fc33726a82`](https://github.com/ARNAV2684/Flickstat/commit/87fc33726a8293c51ee3fe642ec17183bbb7dcca).
- **Changed-path footprint:** 10 paths; frontend: 10.
- **Recovered non-merge change subjects:**
  - Fix data-card rankings, mobile layout, match-viz colours, SEO favicon

#### [PR #29 — Add shareable/downloadable viz across home, match, player, team pages](https://github.com/ARNAV2684/Flickstat/pull/29)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-24T16:44:44+05:30.
- **Recovered commit:** [`09e8c9f99452`](https://github.com/ARNAV2684/Flickstat/commit/09e8c9f99452c4585c1435f78e72e63a0453320a).
- **Changed-path footprint:** 27 paths; frontend: 27.
- **Recovered non-merge change subjects:**
  - Add shareable/downloadable viz across home, match, player, team pages

#### [PR #30 — Widen narrow-device captures to 420px so context header fits one line](https://github.com/ARNAV2684/Flickstat/pull/30)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-24T17:40:44+05:30.
- **Recovered commit:** [`40a16b28838d`](https://github.com/ARNAV2684/Flickstat/commit/40a16b28838d2ed17a8222593f5984c4712b8274).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Widen narrow-device captures to 420px so context header fits one line

#### [PR #31 — Fix export-time image dropout + select white-box on mobile](https://github.com/ARNAV2684/Flickstat/pull/31)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-24T21:25:51+05:30.
- **Recovered commit:** [`8397a8817c24`](https://github.com/ARNAV2684/Flickstat/commit/8397a8817c24bd7b27bf8694f2deda5c41955339).
- **Changed-path footprint:** 11 paths; frontend: 11.
- **Recovered non-merge change subjects:**
  - Fix export-time image dropout + <select> white-box on mobile

#### [PR #32 — Fix iOS image dropout + watermark flash on export](https://github.com/ARNAV2684/Flickstat/pull/32)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-25T00:36:20+05:30.
- **Recovered commit:** [`ddc477498cc7`](https://github.com/ARNAV2684/Flickstat/commit/ddc477498cc7a8f6eb3f7afbe8e0db94ad698088).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Capture off-screen with pre-inlined data-URI images

#### [PR #33 — Stop "use cache" from caching null on RPC error](https://github.com/ARNAV2684/Flickstat/pull/33)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-27T18:54:15+05:30.
- **Recovered commit:** [`7357d9269fcf`](https://github.com/ARNAV2684/Flickstat/commit/7357d9269fcf6f4d25d19c8c1afe1997b0e6bc04).
- **Changed-path footprint:** 6 paths; frontend: 6.
- **Recovered non-merge change subjects:**
  - Stop "use cache" from caching null on RPC error

#### [PR #34 — Player comparison flow — radar overlay + curated stat tables + share modal](https://github.com/ARNAV2684/Flickstat/pull/34)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-29T08:16:19+05:30.
- **Recovered commit:** [`155ef07e4b8b`](https://github.com/ARNAV2684/Flickstat/commit/155ef07e4b8bb4213c28ac61650c198ba55d5b95).
- **Changed-path footprint:** 15 paths; backend: 1, frontend: 14.
- **Recovered non-merge change subjects:**
  - Compare flow — Phase 4: polish + correctness fixes
  - Compare flow — Phase 3: entry point (button + search modal)
  - Compare flow — Phase 2: page + components
  - Compare flow — Phase 1: data layer

#### [PR #35 — Heatmap: per-match filter + adaptive density rendering + canvas-export fix](https://github.com/ARNAV2684/Flickstat/pull/35)

- **Status:** Merged.
- **Merge timestamp:** 2026-04-30T17:43:56+05:30.
- **Recovered commit:** [`33c03cf6b07f`](https://github.com/ARNAV2684/Flickstat/commit/33c03cf6b07f6b851caeab6410141a7c7350ea0d).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - Heatmap: per-match filter + adaptive density rendering

#### [PR #36 — Empty PR](https://github.com/ARNAV2684/Flickstat/pull/36)

- **Status:** Merged (GitHub metadata; merge not reachable here).
- **Merge timestamp:** 2026-05-02T13:00:17Z.
- **Evidence note:** No independently attributable net feature; GitHub marks it merged.

#### [PR #37 — Fix CI: drop chromium-browser snap that breaks on Ubuntu 24.04](https://github.com/ARNAV2684/Flickstat/pull/37)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-02T18:30:16+05:30.
- **Recovered commit:** [`08c000150a41`](https://github.com/ARNAV2684/Flickstat/commit/08c000150a41b9c1282dc65dc0da8eed1677e4e8).
- **Changed-path footprint:** 1 paths; .github: 1.
- **Recovered non-merge change subjects:**
  - Fix CI: drop chromium-browser apt package that fails on Ubuntu 24.04
  - chore: empty PR

#### [PR #38 — Player profile: expand Advanced Stats with discipline, set-piece, geometric pass, and clean-sheet metrics](https://github.com/ARNAV2684/Flickstat/pull/38)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-03T14:17:56+05:30.
- **Recovered commit:** [`5420f3e8d0d6`](https://github.com/ARNAV2684/Flickstat/commit/5420f3e8d0d6b46f58aa402ab7e562e3db69031f).
- **Changed-path footprint:** 8 paths; backend: 1, frontend: 7.
- **Recovered non-merge change subjects:**
  - Player profile: expand Advanced Stats with discipline, set-piece, geometric pass, and clean-sheet metrics

#### [PR #39 — compare-feature: adding heatmap and general section on the comparison…](https://github.com/ARNAV2684/Flickstat/pull/39)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-03T17:01:58+05:30.
- **Recovered commit:** [`e5e3e2a32071`](https://github.com/ARNAV2684/Flickstat/commit/e5e3e2a320712927947349662670c95a5f42184a).
- **Changed-path footprint:** 12 paths; frontend: 11, root: 1.
- **Recovered non-merge change subjects:**
  - compare-feature: test commit
  - compare-feature: solving build issues
  - compare-feature: adding heatmap and general section on the comparison page

#### [PR #40 — Compare page: themed-section rewrite + cross-position handling + mobile UX](https://github.com/ARNAV2684/Flickstat/pull/40)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-05T09:37:01+05:30.
- **Recovered commit:** [`4d89d75b64e5`](https://github.com/ARNAV2684/Flickstat/commit/4d89d75b64e591a865db8caf9860770446884d40).
- **Changed-path footprint:** 5 paths; frontend: 5.
- **Recovered non-merge change subjects:**
  - Compare page: themed-section rewrite + cross-position handling + mobile UX fixes

### PRs #41–#80

#### [PR #41 — UCL 2025/26 — knockout finale coverage (BSD-isolated, season-archival)](https://github.com/ARNAV2684/Flickstat/pull/41)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-07T00:40:10+05:30.
- **Recovered commit:** [`29de245c7689`](https://github.com/ARNAV2684/Flickstat/commit/29de245c7689b2307944f98925e07bfa7a6513c8).
- **Changed-path footprint:** 21 paths; backend: 4, frontend: 17.
- **Recovered non-merge change subjects:**
  - ucl-team-stats: fixed label width so bar lengths are uniform
  - ucl: colour-clash resolver — fall back away to secondary on red-vs-red
  - ucl: bridge mononyms + filter BSD junk incidents
  - ucl-lineup: fall back to photo_url when cutout_url is null
  - ucl/[season]: add generateStaticParams for landing page
  - ucl-team-stats: explicit number type on inline format callbacks
  - ucl-player-ratings: fix TS conversion error on table cell access
  - scrapers/bsd: dedupe in-batch composite keys before upsert
  - ucl: dark/glassmorphism redesign + four new visualisations
  - frontend: UCL landing page + home band
  - frontend: UCL match page MVP — header, key events, lineup, shot map
  - frontend: UCL types + query module
  - db/schemas.sql: add UCL frontend RPCs + NULL-distinct constraint fix
  - scrapers/bsd: per-endpoint circuit breaker on event details
  - scrapers/bsd: fill in UCL_TEAM_IDS for Arsenal and Atlético
  - scrapers/bsd: bump request timeout 30s -> 90s
  - enrichment/thesportsdb_ucl: add 'Paris SG' alias for PSG
  - enrichment/thesportsdb_ucl: club-name aliases for PSG and Bayern
  - enrichment/thesportsdb_ucl: badges + photos for the three non-PL UCL clubs
  - scrapers/bsd: add UCL 2025/26 scraper for BSD provider
  - schemas.sql: add raw_bsd_* tables for UCL 2025/26 coverage

#### [PR #42 — vedant/compare-feature:shot map+progress bars on compare page](https://github.com/ARNAV2684/Flickstat/pull/42)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-07T00:57:58+05:30.
- **Recovered commit:** [`8864ad415756`](https://github.com/ARNAV2684/Flickstat/commit/8864ad415756d77cc9a395e37a82e163de80deed).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - vedant/compare-feature:shot map+progress bars on compare page

#### [PR #43 — scrapers/bsd: tolerate BSD lineups field rename (player_id → id)](https://github.com/ARNAV2684/Flickstat/pull/43)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-07T13:29:35+05:30.
- **Recovered commit:** [`6dd32a7544b9`](https://github.com/ARNAV2684/Flickstat/commit/6dd32a7544b934963f12f9d8d077b372742b89cb).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - scrapers/bsd: tolerate either player_id/api_id or id/upstream_id on lineups
  - scrapers/bsd: skip lineup entries without player_id

#### [PR #44 — [WIP] Update documentation for user guide](https://github.com/ARNAV2684/Flickstat/pull/44)

- **Status:** Closed without merge.
- **Interpretation:** Documentation WIP, not a merged guide.

#### [PR #45 — Fix: Add 'ucl' tag to frontend cache revalidation](https://github.com/ARNAV2684/Flickstat/pull/45)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-08T19:32:37+05:30.
- **Recovered commit:** [`bbc1ef02650a`](https://github.com/ARNAV2684/Flickstat/commit/bbc1ef02650abb21dd90d378819eb3b543d1d13e).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Add 'ucl' tag to revalidation whitelist

#### [PR #46 — Fix UCL lineup height](https://github.com/ARNAV2684/Flickstat/pull/46)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-08T23:39:57+05:30.
- **Recovered commit:** [`9ae69c7f78d9`](https://github.com/ARNAV2684/Flickstat/commit/9ae69c7f78d9b3dca2e1b52e61adbcfd0f5599fa).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Fix UCL lineup height

#### [PR #47 — Add RLS policy for anon read access on teams table](https://github.com/ARNAV2684/Flickstat/pull/47)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-09T01:11:39+05:30.
- **Recovered commit:** [`ab0f78cd5561`](https://github.com/ARNAV2684/Flickstat/commit/ab0f78cd5561d535e680ef60ee328ffc9a4f5507).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Add RLS policy for anon read access on teams table

#### [PR #48 — Trending media v1: match cards, Media tab, home rail, daily cron](https://github.com/ARNAV2684/Flickstat/pull/48)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-14T23:28:27+05:30.
- **Recovered commit:** [`fc083764b099`](https://github.com/ARNAV2684/Flickstat/commit/fc083764b0993246ca3c9a18db384998031372cc).
- **Changed-path footprint:** 12 paths; backend: 1, frontend: 10, supabase: 1.
- **Recovered non-merge change subjects:**
  - Use hide-scrollbar (not no-scrollbar) on team tabs + media chips
  - Fix tab pill truncation on narrow viewports
  - Constrain trending rail to lg:max-w-3xl (match Featured Match width)
  - Document daily ingest-trending-media cron (pg_cron + pg_net)
  - Add Format D parser + drop strict category gate on match highlight
  - Ingest: drop embeddable filter, add Format C, swap parser gate
  - Rail polish: drop badge, crop Shorts pillarbox, add scroll buttons
  - Add trending_media → media_channels FK (fixes home rail)
  - Open media_channels to anon read (needed by home trending rail)
  - Add trending rail to home page (closing section)
  - Add Media tab to team page
  - Add match-page highlight card
  - Add media types + query helpers (team / match / rail)
  - Document get_scraped_match_ids RPC + postponement-bug context
  - Fix U21s plural and add Spurs alias in ingest function
  - Add ingest-trending-media edge function (YouTube v1)
  - Add trending_media schema for social media engagement v1

#### [PR #49 — team trajectory graph implemented on the teams page](https://github.com/ARNAV2684/Flickstat/pull/49)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-18T00:33:12+05:30.
- **Recovered commit:** [`687d0b3b05f1`](https://github.com/ARNAV2684/Flickstat/commit/687d0b3b05f16fa6340e5465f39d4a2fefdf9b20).
- **Changed-path footprint:** 8 paths; backend: 1, frontend: 7.
- **Recovered non-merge change subjects:**
  - vedant/team-trajectory-graph: team trajectory graph implemented on the team page under analytics section+Home page basic fixes

#### [PR #50 — Revalidate "media" tag from the daily pipeline](https://github.com/ARNAV2684/Flickstat/pull/50)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-18T22:05:38+05:30.
- **Recovered commit:** [`4e5e2b092b23`](https://github.com/ARNAV2684/Flickstat/commit/4e5e2b092b2335eb1fcd667130cbc7d2b5863edd).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Revalidate "media" tag from the daily pipeline

#### [PR #51 — Mirror goals and substitution stacks on the match page](https://github.com/ARNAV2684/Flickstat/pull/51)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-24T23:26:36+05:30.
- **Recovered commit:** [`4cf040c1196d`](https://github.com/ARNAV2684/Flickstat/commit/4cf040c1196d5f08d5a6649e521d62de85ee6086).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - Mirror match-header goals and key-events substitutions across the centre line

#### [PR #52 — World Cup 2026 DB schema + RPCs (docs sync)](https://github.com/ARNAV2684/Flickstat/pull/52)

- **Status:** Merged.
- **Merge timestamp:** 2026-05-28T00:55:49+05:30.
- **Recovered commit:** [`9046b9e91d05`](https://github.com/ARNAV2684/Flickstat/commit/9046b9e91d0500ca9bcfdf8f84d21d2ea693e66a).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - Document World Cup 2026 DB schema + RPCs

#### [PR #53 — feat(wc): Transfermarkt + WhoScored profile scrapers for World Cup 2026](https://github.com/ARNAV2684/Flickstat/pull/53)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-03T15:39:58+05:30.
- **Recovered commit:** [`c9e64186d9db`](https://github.com/ARNAV2684/Flickstat/commit/c9e64186d9db5744df5665eea7526d8d9e46d403).
- **Changed-path footprint:** 15 paths; backend: 15.
- **Recovered non-merge change subjects:**
  - feat(wc): Transfermarkt + WhoScored profile scrapers for World Cup 2026

#### [PR #54 — WC 2026 — Resolver (raw → canonical, phases 1-3 + validation)](https://github.com/ARNAV2684/Flickstat/pull/54)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-03T22:29:33+05:30.
- **Recovered commit:** [`08a606b5ffee`](https://github.com/ARNAV2684/Flickstat/commit/08a606b5ffeef06ec1d104f2dc36d4f510c3daca).
- **Changed-path footprint:** 4 paths; backend: 4.
- **Recovered non-merge change subjects:**
  - wc(resolver): fix validator pagination (stable order)
  - wc(resolver): Sprint 4 — validation + idempotency
  - wc(resolver): Sprint 3 — WhoScored -> map onto canonical
  - wc(resolver): Sprint 2 — TM -> canonical wc_players (finals only)
  - wc(resolver): Sprint 1 (groups+teams) + Sprint 1.5 (squad snapshot)

#### [PR #55 — WC 2026 — TheSportsDB imagery (team badges + player photos)](https://github.com/ARNAV2684/Flickstat/pull/55)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-04T17:39:44+05:30.
- **Recovered commit:** [`b3192bafc84e`](https://github.com/ARNAV2684/Flickstat/commit/b3192bafc84e0b6c8eb08c8ccc597d69ba8f4448).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - wc(enrichment): TheSportsDB run complete + docs
  - wc(enrichment): player-run resilience (db retry + per-player guard)
  - wc(enrichment): TheSportsDB — module + Phase 1 teams (DONE)

#### [PR #56 — WC 2026 — Legends, historic records & trophy cabinets](https://github.com/ARNAV2684/Flickstat/pull/56)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-05T18:20:24+05:30.
- **Recovered commit:** [`d3e98a351e8f`](https://github.com/ARNAV2684/Flickstat/commit/d3e98a351e8f946e7301879a6a7cb18dc4e829c0).
- **Changed-path footprint:** 7 paths; backend: 7.
- **Recovered non-merge change subjects:**
  - wc(docs): document Legends & Historic + trophy cabinets in CLAUDE.md
  - wc(enrichment): legend trophy cabinet (TM truth + TheSportsDB images)
  - wc(seed): player history - 48 legends' WC journeys (129 rows)
  - wc(seed): derive player_history.finish_with_team from team history
  - wc(seed): team history chunk 6 - FINAL (338 rows, all 44 historied nations)
  - wc(seed): team history chunk 5 - 8 nations (321 total); all passed official-total checksum (Tunisia/Algeria/Norway/Egypt/Ivory Coast/South Africa/Bosnia/Qatar)
  - wc(seed): team history chunk 4 - 7 non-legend nations (297 total)
  - wc(seed): team history chunk 3 - last 6 legend nations (233 total)
  - wc(seed): team history chunk 2 - 8 more legend nations (196 total)
  - wc(seed): team history chunk 1 - 8 legend nations (131 rows)
  - wc(seed): legends/historic loader + roster (is_legend flagging done)

#### [PR #57 — WC 2026 — Fixtures & standings (full 104-match schedule)](https://github.com/ARNAV2684/Flickstat/pull/57)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-05T23:30:45+05:30.
- **Recovered commit:** [`de5db5bc7839`](https://github.com/ARNAV2684/Flickstat/commit/de5db5bc7839a6e69fb79b2c89ab5ca1be065f94).
- **Changed-path footprint:** 4 paths; backend: 4.
- **Recovered non-merge change subjects:**
  - wc(docs): document fixtures + standings in CLAUDE.md
  - wc(seed): fixtures + standings - full 104-match schedule

#### [PR #58 — WC 2026 — frontend handoff brief](https://github.com/ARNAV2684/Flickstat/pull/58)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-06T01:51:24+05:30.
- **Recovered commit:** [`f08911bf7e2c`](https://github.com/ARNAV2684/Flickstat/commit/f08911bf7e2cf9748a7a9aaa93e4ece5f3577454).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - wc(docs): frontend handoff brief

#### [PR #59 — World Cup 2026 frontend: hub homepage + group pages + full bracket](https://github.com/ARNAV2684/Flickstat/pull/59)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-06T15:57:15+05:30.
- **Recovered commit:** [`b618ef9d88a9`](https://github.com/ARNAV2684/Flickstat/commit/b618ef9d88a97079240f9c41e466c0f8c093a448).
- **Changed-path footprint:** 30 paths; frontend: 30.
- **Recovered non-merge change subjects:**
  - wc(frontend): mark hub/group/bracket done in CLAUDE.md, note Vedant handoff
  - wc(frontend): full knockout bracket page
  - wc(frontend): group detail page + match-bar links
  - wc(frontend): document WC frontend architecture in CLAUDE.md
  - wc(frontend): World Cup 2026 tournament hub homepage
  - wc(frontend): scaffold /world-cup area + homepage data layer
  - wc(frontend): move EPL home to /leagues/premier-league + WC root metadata

#### [PR #60 — vedant/worldcup: player profile colours+ sticky wc-groups ticker+trop…](https://github.com/ARNAV2684/Flickstat/pull/60)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-07T17:51:44+05:30.
- **Recovered commit:** [`1fbaa3fd2dc0`](https://github.com/ARNAV2684/Flickstat/commit/1fbaa3fd2dc0bf75d81cd5c284f2e768c2e0a612).
- **Changed-path footprint:** 32 paths; frontend: 32.
- **Recovered non-merge change subjects:**
  - vedant/worldcup:lock.json file
  - vedant/worldcup: player profile colours+ sticky wc-groups ticker+trophy cabinet+basic players page

#### [PR #61 — World Cup 2026: player + nation + match pages, search, fixes](https://github.com/ARNAV2684/Flickstat/pull/61)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-08T07:28:21+05:30.
- **Recovered commit:** [`c924af8e71bd`](https://github.com/ARNAV2684/Flickstat/commit/c924af8e71bd9dab3054be4d138c055a838654a1).
- **Changed-path footprint:** 30 paths; frontend: 30.
- **Recovered non-merge change subjects:**
  - wc(frontend): match page (/worldcup/match/[match_no])
  - wc(frontend): nation page tabs (Squad/Standings/History + placeholders)
  - wc(frontend): nation/team page (/worldcup/team/[slug])
  - wc(frontend): compact EPL-style WC player header
  - wc(frontend): history-aware back + player-profile mobile polish
  - wc(frontend): data-rich player profile — trophies for all + full season stats
  - wc(frontend): search WC-first + EPL fallback, cutout consistency
  - wc(frontend): WC-native player page for all 1,246 squad members
  - wc(frontend): fix dev resolution + broken css import from the merge

#### [PR #62 — WC 2026: live data pipeline handoff (backend)](https://github.com/ARNAV2684/Flickstat/pull/62)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-08T13:21:47+05:30.
- **Recovered commit:** [`e92dc35cb65d`](https://github.com/ARNAV2684/Flickstat/commit/e92dc35cb65da7ec51343ab7486568fa103a9290).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - wc(docs): live data pipeline handoff

#### [PR #63 — WC: collision-safe player slugs + doc sync (honours, TM squad)](https://github.com/ARNAV2684/Flickstat/pull/63)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-09T15:43:47+05:30.
- **Recovered commit:** [`ae91ab47c7db`](https://github.com/ARNAV2684/Flickstat/commit/ae91ab47c7db32f8508e81452030014abddff0f9).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - WC: collision-safe player slugs + doc sync for honours/squad tables

#### [PR #64 — PL cold storage (bake-on-demand) + World Cup on-demand ISR wiring](https://github.com/ARNAV2684/Flickstat/pull/64)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-09T22:22:25+05:30.
- **Recovered commit:** [`8cb719eb0c6d`](https://github.com/ARNAV2684/Flickstat/commit/8cb719eb0c6d52a5318f0c1ddcf992ed84e93eb4).
- **Changed-path footprint:** 11 paths; backend: 2, frontend: 9.
- **Recovered non-merge change subjects:**
  - docs: mark rendering-strategy plan implemented; note PL cold storage + WC revalidate wiring
  - PL cold storage (bake-on-demand) + World Cup on-demand ISR wiring

#### [PR #65 — WC bracket refactor: zoomable tournament-bracket canvas](https://github.com/ARNAV2684/Flickstat/pull/65)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-09T22:44:20+05:30.
- **Recovered commit:** [`737aea342998`](https://github.com/ARNAV2684/Flickstat/commit/737aea342998113fe0d187f9409a4be4e6e61844).
- **Changed-path footprint:** 20 paths; frontend: 20.
- **Recovered non-merge change subjects:**
  - WC bracket refactor: zoomable tournament-bracket canvas with connectors

#### [PR #66 — World Cup prediction game: auth, predictions, scoring, leaderboard, profiles](https://github.com/ARNAV2684/Flickstat/pull/66)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-10T17:20:53+05:30.
- **Recovered commit:** [`263d810cbef1`](https://github.com/ARNAV2684/Flickstat/commit/263d810cbef1c88adaab53ffa6767e3634c3273e).
- **Changed-path footprint:** 44 paths; docs: 2, frontend: 35, supabase: 7.
- **Recovered non-merge change subjects:**
  - Sprint E: lineup-gated dimensions (formation + pass connections)
  - Auth: username onboarding for first-time sign-ins
  - Sprint D/E: results overlay + tactical-CV profile
  - Sprint D: scoring engine, results release, leaderboard
  - Auth: keep Google sign-in only, drop Apple button
  - Fix auth + prediction save
  - Sprint C: prediction UI (early dimensions)
  - Add prediction game: auth, data model, Sprint C foundation

#### [PR #67 — Fix auth session (apex/www cookie split) + account nav, profile & leaderboard identity](https://github.com/ARNAV2684/Flickstat/pull/67)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-10T23:09:56+05:30.
- **Recovered commit:** [`52b011f131f0`](https://github.com/ARNAV2684/Flickstat/commit/52b011f131f087badb0a5c6728c700687b088273).
- **Changed-path footprint:** 11 paths; frontend: 11.
- **Recovered non-merge change subjects:**
  - Leaderboard: show @username as the player's identity
  - Account: header avatar nav + enhanced profile with username editing
  - Auth: pin redirect origin to canonical host

#### [PR #68 — WC player profile: don't show a grid of zeros for summary-only competitions](https://github.com/ARNAV2684/Flickstat/pull/68)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-10T23:23:15+05:30.
- **Recovered commit:** [`c2c8a235814e`](https://github.com/ARNAV2684/Flickstat/commit/c2c8a235814e083419bb10958ef7d5fb1659a37f).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC season form: hide the detail grid for summary-only competitions

#### [PR #69 — WC live pipeline: scrapers + transforms + orchestrator + BSD resolver](https://github.com/ARNAV2684/Flickstat/pull/69)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T01:04:19+05:30.
- **Recovered commit:** [`826043643362`](https://github.com/ARNAV2684/Flickstat/commit/826043643362f68dadd90a6af4b3554e1b903ce0).
- **Changed-path footprint:** 16 paths; backend: 5, frontend: 6, supabase: 5.
- **Recovered non-merge change subjects:**
  - WC pipeline: BSD resolver pass (Phase 4)
  - WC pipeline: run_live_pipeline.py orchestrator
  - WC pipeline: pass-links pg_actuals transform
  - WC pipeline: formation transform + unified WhoScored actuals action
  - WC pipeline: flanks pg_actuals transform + admin control
  - WC pipeline: WhoScored lineups + formations scraper
  - WC pipeline: WhoScored events scraper
  - Admin: Build-actuals control next to Release
  - WC pipeline: pg_actuals transform from BSD raw rows (possession, shots-on-target, shot map)
  - WC BSD scraper: natural-key shots constraint (no duplicates on re-scrape)
  - WC pipeline: BSD scraper + raw lineups table

#### [PR #70 — WC live data: BSD WebSocket relay + live match UI](https://github.com/ARNAV2684/Flickstat/pull/70)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T11:34:31+05:30.
- **Recovered commit:** [`4e75d8663235`](https://github.com/ARNAV2684/Flickstat/commit/4e75d86632358dac8ba947c22107356d76866ee4).
- **Changed-path footprint:** 6 paths; backend: 2, frontend: 2, supabase: 2.
- **Recovered non-merge change subjects:**
  - WC live: bulk-map BSD WC fixtures to wc_matches (group stage)
  - WC live: live match region on the match page (A3, Supabase Realtime)
  - WC live: BSD WebSocket relay (A2) + drop dead HTTP route
  - WC live: BSD webhook receiver (capture-first) + inbox table

#### [PR #71 — WC backend: BSD resolver 99.8% + squad-update runner + relay deploy](https://github.com/ARNAV2684/Flickstat/pull/71)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T14:18:24+05:30.
- **Recovered commit:** [`e6a0e4a8450f`](https://github.com/ARNAV2684/Flickstat/commit/e6a0e4a8450f7ca86ebaa104ad6a7409173ac745).
- **Changed-path footprint:** 9 paths; backend: 8, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC live: relay --watch (always-on) + Oracle/Docker deploy artifacts
  - WC: run_squad_update.py — one-command squad churn re-resolution
  - WC live: wire pipeline step 6 to the BSD lineups resolver pass
  - WC: BSD squad harvest + resolve to 99.7% (proactive player bridge)

#### [PR #72 — Add scheduled WC live pipeline workflow (WARP-routed, externally triggered)](https://github.com/ARNAV2684/Flickstat/pull/72)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T19:14:29+05:30.
- **Recovered commit:** [`f297630f490d`](https://github.com/ARNAV2684/Flickstat/commit/f297630f490db3101218ef2e69bb4011473764bd).
- **Changed-path footprint:** 1 paths; .github: 1.
- **Recovered non-merge change subjects:**
  - WC live: scheduled GitHub Actions pipeline (WARP-routed, externally triggered)

#### [PR #73 — WC hub: living-dashboard homepage (fixtures, leaderboards, predict promo)](https://github.com/ARNAV2684/Flickstat/pull/73)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T19:15:21+05:30.
- **Recovered commit:** [`32637ad16689`](https://github.com/ARNAV2684/Flickstat/commit/32637ad1668937f5686f992fa94bea587673b4b6).
- **Changed-path footprint:** 14 paths; frontend: 13, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC hub: living-dashboard homepage (fixtures, leaderboards, predict promo)

#### [PR #74 — Fix auth 429 (self-inflicted rate limiter) + login/welcome logo & callback hardening](https://github.com/ARNAV2684/Flickstat/pull/74)

- **Status:** Closed without merge.
- **Interpretation:** Closed attempt; merged replacement #75 carries the auth fix.

#### [PR #75 — Fix auth 429 (self-inflicted rate limiter) + login/welcome logo & callback hardening](https://github.com/ARNAV2684/Flickstat/pull/75)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T20:35:16+05:30.
- **Recovered commit:** [`6d1346e6d5bf`](https://github.com/ARNAV2684/Flickstat/commit/6d1346e6d5bfc7e398fd43bca6fd88ca52d1e3fc).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - Fix auth 429 (self-inflicted rate limiter) + login/welcome logo + callback hardening

#### [PR #76 — Bump /api/* rate limit 100 → 300 req/min/IP](https://github.com/ARNAV2684/Flickstat/pull/76)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-11T20:41:22+05:30.
- **Recovered commit:** [`d0d908888138`](https://github.com/ARNAV2684/Flickstat/commit/d0d908888138524a52d6ea4d9ff8c4cf6c5b8556).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Bump /api/* rate limit 100 -> 300 req/min/IP

#### [PR #77 — Predict: flank input as EPL-style pitch-channel bars](https://github.com/ARNAV2684/Flickstat/pull/77)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T00:06:59+05:30.
- **Recovered commit:** [`7acd03ce85dd`](https://github.com/ARNAV2684/Flickstat/commit/7acd03ce85ddf871b998e140c77afbb65e557d73).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Predict: flank input as EPL-style pitch-channel bars

#### [PR #78 — Predict: auto-open lineup dimensions 1h pre-kickoff + wire BSD XIs](https://github.com/ARNAV2684/Flickstat/pull/78)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T00:25:22+05:30.
- **Recovered commit:** [`5b7d2c885d23`](https://github.com/ARNAV2684/Flickstat/commit/5b7d2c885d2304b031771a19d76f2d06f355c19a).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - Predict: auto-open lineup-gated dims 1h pre-kickoff + wire BSD XIs

#### [PR #79 — WC live hotfixes (opening day): signed-in RLS read access + REST match clock](https://github.com/ARNAV2684/Flickstat/pull/79)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T09:35:18+05:30.
- **Recovered commit:** [`ce55bc5adcda`](https://github.com/ARNAV2684/Flickstat/commit/ce55bc5adcda251afa0526704afab9c295f4af58).
- **Changed-path footprint:** 2 paths; backend: 1, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC live: source match clock (minute/period/status) from BSD REST, not the WS
  - WC: fix RLS — public-read tables readable by authenticated, not just anon

#### [PR #80 — WC home: featured live/last match + predict bar, leagues ticker, nav & search](https://github.com/ARNAV2684/Flickstat/pull/80)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T09:46:42+05:30.
- **Recovered commit:** [`294c4adf3d50`](https://github.com/ARNAV2684/Flickstat/commit/294c4adf3d5095d9ddaceb29d06ec917d5d02e2f).
- **Changed-path footprint:** 13 paths; frontend: 13.
- **Recovered non-merge change subjects:**
  - WC home: featured live/last match + predict bar, leagues ticker, nav + search

### PRs #81–#120

#### [PR #81 — Nav: repoint "Matches" → World Cup knockout bracket](https://github.com/ARNAV2684/Flickstat/pull/81)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T09:50:12+05:30.
- **Recovered commit:** [`11e455806833`](https://github.com/ARNAV2684/Flickstat/commit/11e4558068331669f812da66af1d96f45fb528dd).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - Nav: label the bracket button "Survivors"
  - Nav: repoint "Matches" → World Cup knockout bracket

#### [PR #82 — WC hub placement + drop predict promo, remove PL UCL band, fix bracket logos at default zoom](https://github.com/ARNAV2684/Flickstat/pull/82)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T10:13:20+05:30.
- **Recovered commit:** [`ea3f6786544f`](https://github.com/ARNAV2684/Flickstat/commit/ea3f6786544f774c7a0f84aa6545e99f1d809400).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - WC hub placement, drop predict promo + PL UCL band, fix bracket logos at L3

#### [PR #83 — WC post-match pipeline: WhoScored match bridge + lineups-in-events + self-healing player-stats](https://github.com/ARNAV2684/Flickstat/pull/83)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T10:23:39+05:30.
- **Recovered commit:** [`d6ce4663a06f`](https://github.com/ARNAV2684/Flickstat/commit/d6ce4663a06f1690281fbca82d0a4c849387293c).
- **Changed-path footprint:** 5 paths; backend: 5.
- **Recovered non-merge change subjects:**
  - WC pipeline: lineups-in-events + self-healing BSD player-stats backfill
  - WC pipeline: bridge WhoScored matches -> canonical (wc_match_external_ids)

#### [PR #84 — WC match page: wire Match Stats card to real BSD data (card 1 of 6)](https://github.com/ARNAV2684/Flickstat/pull/84)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T10:50:45+05:30.
- **Recovered commit:** [`e047ed5ec668`](https://github.com/ARNAV2684/Flickstat/commit/e047ed5ec668b218eba2fe5b289b3f48eb7e6c8b).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - WC match page: wire the Match Stats card to real BSD data

#### [PR #85 — World Cup 2026: wire match / player / nation pages + YouTube highlights + homepage revamp](https://github.com/ARNAV2684/Flickstat/pull/85)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T18:31:01+05:30.
- **Recovered commit:** [`8f829dd9ba2a`](https://github.com/ARNAV2684/Flickstat/commit/8f829dd9ba2ad666002824adebd61444b50c076a).
- **Changed-path footprint:** 41 paths; backend: 4, frontend: 30, supabase: 7.
- **Recovered non-merge change subjects:**
  - Fix CI build: MediaGrid clock read during WC nation-page prerender
  - WC: fix missing lineup (canonical team names) + homepage revamp
  - WC YouTube media: wire match / nation / hub + pipeline ingest
  - WC YouTube media: tables + ingest edge function (FIFA channel)
  - WC nation analytics: add Press Height + Foul Matrix comparison panels
  - WC nation page: wire the Analytics tab (team tournament aggregates)
  - WC nation page: wire the Lineups tab
  - WC GK maps: clamp out-of-bounds save dot + fix EPL label
  - WC player page: goalkeeper-specific maps
  - WC tournament stats: drop the corner FIFA watermark (looked off)
  - WC tournament stats strip: World Cup styling + responsive grid
  - WC player page: tournament Key Stats strip
  - WC player maps: fix opponent/venue/label + defensive counts; neutral-venue + WC label
  - WC player page: wire per-tournament event maps (shot/touch/pass/defensive)
  - WC odds: rich per-bookmaker markets (best price, movement, corners, DNB, double chance)
  - WC match page: split pre-match vs post-match + rich pre-match odds
  - WC match page: fix StatBars never rendering (wrong column in team-stats reader)
  - WC match page: wrap viz in Shareable (export/share-to-PNG), like EPL
  - WC match page: compact highlights + link players to WC profiles
  - WC resolver: bridge WhoScored lineup players missed by profile match (by shirt)
  - WC match page round 2: header key events, fix Unknowns, flank + scatter, shot photos, highlights fix
  - WC match page: wire 5 analysis cards + highlights + Summary/Stats tabs

#### [PR #86 — Admin: one-tap Score-this-match](https://github.com/ARNAV2684/Flickstat/pull/86)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-12T18:50:54+05:30.
- **Recovered commit:** [`d172fb246217`](https://github.com/ARNAV2684/Flickstat/commit/d172fb24621777931289adce35eb43c6a566e626).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - Admin: one-tap Score-this-match (resolve provider ids from canonical layer)

#### [PR #87 — WC featured match: drive live score from wc_live_snapshots over websocket](https://github.com/ARNAV2684/Flickstat/pull/87)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T01:22:32+05:30.
- **Recovered commit:** [`30acc0bc3d14`](https://github.com/ARNAV2684/Flickstat/commit/30acc0bc3d147904cd421c591121d302a18d8efc).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - WC featured match: drive live score from wc_live_snapshots over websocket

#### [PR #88 — WC hub: "The Last Dance" legends rail replaces Young Guns / Star Power; fixtures moved up](https://github.com/ARNAV2684/Flickstat/pull/88)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T01:31:34+05:30.
- **Recovered commit:** [`5a6efbd3b475`](https://github.com/ARNAV2684/Flickstat/commit/5a6efbd3b47547c71c0eea52bf05cd7892a5df2b).
- **Changed-path footprint:** 5 paths; frontend: 5.
- **Recovered non-merge change subjects:**
  - WC hub: "The Last Dance" legends rail replaces Young Guns / Star Power; fixtures up

#### [PR #89 — WC ticker: mute the brand gradient to a subtle wash](https://github.com/ARNAV2684/Flickstat/pull/89)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T01:35:10+05:30.
- **Recovered commit:** [`f2aaeb6de73e`](https://github.com/ARNAV2684/Flickstat/commit/f2aaeb6de73ea6bd4bcf85022cde52fbec7f0eaa).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC ticker: mute the brand gradient to a subtle wash

#### [PR #90 — Match odds: consensus price, no bookmaker names](https://github.com/ARNAV2684/Flickstat/pull/90)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T01:48:07+05:30.
- **Recovered commit:** [`772b238d2fad`](https://github.com/ARNAV2684/Flickstat/commit/772b238d2fad4b6bfcada7587669694ac575ce3c).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Match odds: consensus price, no bookmaker names

#### [PR #91 — WC player profile: plain-English stat labels](https://github.com/ARNAV2684/Flickstat/pull/91)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T01:56:10+05:30.
- **Recovered commit:** [`45fcd0b5e88d`](https://github.com/ARNAV2684/Flickstat/commit/45fcd0b5e88d953495d17c7ce9c7807bfdc4eb26).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - WC player profile: plain-English stat labels

#### [PR #92 — Featured match: rolling predict queue — never offer the ongoing match](https://github.com/ARNAV2684/Flickstat/pull/92)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T02:25:16+05:30.
- **Recovered commit:** [`0bce8beec118`](https://github.com/ARNAV2684/Flickstat/commit/0bce8beec118fcbcfe2ee29a6c9ee8d3f8cb09e4).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - Featured match: rolling predict queue — promote next match at kickoff via websocket
  - Predict bar: never offer the ongoing match — roll to the next predictable one

#### [PR #93 — WC hub: move trending highlights up to the matchday block](https://github.com/ARNAV2684/Flickstat/pull/93)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T02:25:27+05:30.
- **Recovered commit:** [`d683bdb6faae`](https://github.com/ARNAV2684/Flickstat/commit/d683bdb6faae93dbd5f9113aa12faf19a7e25e76).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC hub: move trending highlights up to the matchday block

#### [PR #94 — WC hub: stop team names truncating on narrow phones](https://github.com/ARNAV2684/Flickstat/pull/94)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T02:57:49+05:30.
- **Recovered commit:** [`a3696c531c70`](https://github.com/ARNAV2684/Flickstat/commit/a3696c531c702fdcb369887633a1dfecea38e97e).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - WC hub: stop team names truncating on narrow phones

#### [PR #95 — WC live pipeline: split fast/slow paths (+ timeout bump)](https://github.com/ARNAV2684/Flickstat/pull/95)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T13:07:02+05:30.
- **Recovered commit:** [`2e7011fc94f8`](https://github.com/ARNAV2684/Flickstat/commit/2e7011fc94f8f8493f800effcb07a1549f9ac232).
- **Changed-path footprint:** 3 paths; .github: 3.
- **Recovered non-merge change subjects:**
  - WC pipeline: split fast live path from slow WhoScored scrape
  - WC live pipeline: raise job timeout 60 → 120 min

#### [PR #96 — WC: fix BSD-bridge id ambiguity (blank stats/shot maps) + flag own goals](https://github.com/ARNAV2684/Flickstat/pull/96)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-13T18:51:12+05:30.
- **Recovered commit:** [`6d8127b1a995`](https://github.com/ARNAV2684/Flickstat/commit/6d8127b1a995297b1ec72e51cfcf8524c8d84c33).
- **Changed-path footprint:** 6 paths; frontend: 6.
- **Recovered non-merge change subjects:**
  - WC match page: flag own goals on the shot map + in the header scorer list
  - WC player page: fix BSD-bridge id ambiguity + flag own goals on the shot map

#### [PR #97 — Prediction game: round/per-match leaderboards, account history, tap-to-connect pass links](https://github.com/ARNAV2684/Flickstat/pull/97)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-14T01:56:33+05:30.
- **Recovered commit:** [`12769d3de344`](https://github.com/ARNAV2684/Flickstat/commit/12769d3de344e48eda8ae6ad03b639d270db1865).
- **Changed-path footprint:** 9 paths; frontend: 7, supabase: 2.
- **Recovered non-merge change subjects:**
  - Predict: tap-to-connect pass-link pitch + lineup-gated teaser
  - Predictions: round + per-match leaderboards + account prediction history

#### [PR #98 — Predict: on-brand Formation dropdown (matches leaderboard match selector)](https://github.com/ARNAV2684/Flickstat/pull/98)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-14T10:30:35+05:30.
- **Recovered commit:** [`fc9766ce4364`](https://github.com/ARNAV2684/Flickstat/commit/fc9766ce436437b1cd0523b826fa7be812864a87).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Predict: on-brand Formation dropdown (matches leaderboard match selector)

#### [PR #99 — WC live: show goal scorers (live timeline via BSD incidents)](https://github.com/ARNAV2684/Flickstat/pull/99)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-14T12:53:39+05:30.
- **Recovered commit:** [`1b473b65ac57`](https://github.com/ARNAV2684/Flickstat/commit/1b473b65ac57a437f40eaff0ee3e68a0d9640114).
- **Changed-path footprint:** 3 paths; backend: 1, frontend: 1, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC live: show goal scorers (live timeline via BSD incidents)

#### [PR #100 — WC relay: capture confirmed lineups in the pre-kickoff window](https://github.com/ARNAV2684/Flickstat/pull/100)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-15T00:55:22+05:30.
- **Recovered commit:** [`565d17a8ade5`](https://github.com/ARNAV2684/Flickstat/commit/565d17a8ade54a5c3743abe74c4214266c2c994c).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - WC relay: capture confirmed lineups in the pre-kickoff window

#### [PR #101 — Allow the portfolio (arnav.works) to iframe Flickstat; block other origins](https://github.com/ARNAV2684/Flickstat/pull/101)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-16T03:42:48+05:30.
- **Recovered commit:** [`b78c432a83c7`](https://github.com/ARNAV2684/Flickstat/commit/b78c432a83c7dcd789b65af766de6067e5191a6a).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Allow the portfolio (arnav.works) to iframe Flickstat; block other origins

#### [PR #102 — Allow arnav2684.github.io to iframe Flickstat](https://github.com/ARNAV2684/Flickstat/pull/102)

- **Status:** Merged (GitHub metadata; merge not reachable here).
- **Merge timestamp:** 2026-06-15T23:04:15Z.
- **Evidence note:** Historical iframe-allowlist work; overlapping #101/#103. Individual merge is not reachable at this revision.

#### [PR #103 — Allow arnav2684.github.io to iframe Flickstat](https://github.com/ARNAV2684/Flickstat/pull/103)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-16T05:01:33+05:30.
- **Recovered commit:** [`1133a7dcbbff`](https://github.com/ARNAV2684/Flickstat/commit/1133a7dcbbffec539603d2b4a7bb952b126cade6).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Allow arnav2684.github.io to iframe Flickstat

#### [PR #104 — WC pipeline: bump timeout 120 -> 180 min](https://github.com/ARNAV2684/Flickstat/pull/104)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-16T20:11:56+05:30.
- **Recovered commit:** [`1c3a3ae93d99`](https://github.com/ARNAV2684/Flickstat/commit/1c3a3ae93d9923221864b1b1d28ca2ce98270563).
- **Changed-path footprint:** 2 paths; .github: 2.
- **Recovered non-merge change subjects:**
  - WC pipeline: bump timeout 120 -> 180 min

#### [PR #105 — WC match header: fix own-goal attribution](https://github.com/ARNAV2684/Flickstat/pull/105)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-18T03:00:18+05:30.
- **Recovered commit:** [`0dafc64989cb`](https://github.com/ARNAV2684/Flickstat/commit/0dafc64989cb500cf737c5778d796c671f97ef91).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - WC match header: surname + stoppage-time scorer convention
  - WC match header: fix own-goal attribution

#### [PR #106 — WC hub: 'The Icons' heading + top performers under the live score](https://github.com/ARNAV2684/Flickstat/pull/106)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-18T03:00:32+05:30.
- **Recovered commit:** [`266ca5ba5a57`](https://github.com/ARNAV2684/Flickstat/commit/266ca5ba5a57b2f80838033780b77f40476cdca7).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - WC hub: rename legends section to 'The Icons' + lift top performers under the live score

#### [PR #107 — WC Top Performers: per-player map visualizations](https://github.com/ARNAV2684/Flickstat/pull/107)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-18T03:15:40+05:30.
- **Recovered commit:** [`9b21d41f5a49`](https://github.com/ARNAV2684/Flickstat/commit/9b21d41f5a49ff44165e5bee6bcd21b7a53d3146).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC Top Performers: add per-player map visualizations (EPL-style)

#### [PR #108 — Arnav/Shareable Download World Cup Stat Card](https://github.com/ARNAV2684/Flickstat/pull/108)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-19T05:49:04Z.
- **Recovered commit:** [`daf4e12c0c13`](https://github.com/ARNAV2684/Flickstat/commit/daf4e12c0c13ffaccddf17bdcf052efe6ed3e3d8).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC Top Performers: add share/download to the stat cards (EPL-style)

#### [PR #109 — WC resolver: team-name aliases (fix Cape Verde resolution)](https://github.com/ARNAV2684/Flickstat/pull/109)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-23T16:44:22+05:30.
- **Recovered commit:** [`14fbd5316118`](https://github.com/ARNAV2684/Flickstat/commit/14fbd531611836ba9c69e9497de5ceca33e7cbb9).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - WC resolver: team-name aliases for Cabo Verde + Côte d'Ivoire

#### [PR #110 — WC viz polish: match scatter + pass-network fixes](https://github.com/ARNAV2684/Flickstat/pull/110)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-23T22:04:04+05:30.
- **Recovered commit:** [`9da0cb276306`](https://github.com/ARNAV2684/Flickstat/commit/9da0cb2763062a23754861fe979a704628b00b92).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - Pass network: competition label prop (fix "Premier League / 2025-26" on WC)
  - Pass network: drop the "FC" fallback for single-word team names
  - Scatter: enlarge match-header team names, badges, vs + score
  - Polish player comparison scatter (visual only; behavior unchanged)

#### [PR #111 — WC live: ball trajectory feed + on-the-pitch viz](https://github.com/ARNAV2684/Flickstat/pull/111)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-24T01:45:03+05:30.
- **Recovered commit:** [`a989d44c20a0`](https://github.com/ARNAV2684/Flickstat/commit/a989d44c20a019ab015a93be1a1cd804dfc87b40).
- **Changed-path footprint:** 4 paths; backend: 1, frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC live: ball-on-the-pitch viz (reads wc_live_ball via Realtime)
  - WC live: ball trajectory feed (livedata -> wc_live_ball)

#### [PR #112 — WC player viz: radar, head-to-head compare, and Flickstat Grades](https://github.com/ARNAV2684/Flickstat/pull/112)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-25T21:43:49+05:30.
- **Recovered commit:** [`580533b980fd`](https://github.com/ARNAV2684/Flickstat/commit/580533b980fda8c7e65e6090fd33cd6ea16f7de3).
- **Changed-path footprint:** 23 paths; backend: 1, frontend: 19, supabase: 3.
- **Recovered non-merge change subjects:**
  - WC player viz: radar, head-to-head compare, and Flickstat Grades

#### [PR #113 — Fix missing (OG) tag on WC match score line](https://github.com/ARNAV2684/Flickstat/pull/113)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-25T21:44:03+05:30.
- **Recovered commit:** [`e12ceaba2b05`](https://github.com/ARNAV2684/Flickstat/commit/e12ceaba2b0585c17d7a066ae4799f62f01b63a6).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Fix own-goal (OG) tag missing on the WC match score line

#### [PR #114 — WC bracket: show qualified teams in the knockout once groups decide them](https://github.com/ARNAV2684/Flickstat/pull/114)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-26T18:25:38+05:30.
- **Recovered commit:** [`df20c19ce1bc`](https://github.com/ARNAV2684/Flickstat/commit/df20c19ce1bc972bd1ee42bb596a74905362579e).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC bracket: show qualified teams in the knockout once groups decide them

#### [PR #115 — vedant/worldcup: UI fixes +corners filter in pass map](https://github.com/ARNAV2684/Flickstat/pull/115)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-27T12:57:57+05:30.
- **Recovered commit:** [`26e8dad6c26b`](https://github.com/ARNAV2684/Flickstat/commit/26e8dad6c26bd919124d25539dffbc47c66bb1fc).
- **Changed-path footprint:** 8 paths; frontend: 8.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: UI fixes +corners filter in pass map

#### [PR #116 — WC live ball: real-time motion + poll fallback (no refresh needed)](https://github.com/ARNAV2684/Flickstat/pull/116)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-27T14:05:14+05:30.
- **Recovered commit:** [`e87c7e1bb366`](https://github.com/ARNAV2684/Flickstat/commit/e87c7e1bb366761dbc31b0e7a3636a91ed3ab895).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC live ball: offset the carrier figure beside the ball (no longer merged)
  - WC live ball: add a stylized ball-carrier figure dribbling the ball
  - WC live ball: make the safety-net poll adaptive (idle while realtime is healthy)
  - WC live ball: glide the marker in real time + poll fallback (no refresh)

#### [PR #117 — vedant/worldcup: badge UI fixes on player profile](https://github.com/ARNAV2684/Flickstat/pull/117)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-28T00:43:00+05:30.
- **Recovered commit:** [`46b55d7b03d5`](https://github.com/ARNAV2684/Flickstat/commit/46b55d7b03d5c405fa4b7267f0091fc3b4c1691e).
- **Changed-path footprint:** 14 paths; frontend: 13, supabase: 1.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: wc stat card ux fixes and chnaged overall UI
  - vedant/worldcup: best group team feature added on the groups page
  - vedant/worldcup: badge UI fixes on player profile

#### [PR #118 — WC team analytics: drop 'FC' shown beside single-word nations](https://github.com/ARNAV2684/Flickstat/pull/118)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-28T13:36:04+05:30.
- **Recovered commit:** [`58cc01fc0ce3`](https://github.com/ARNAV2684/Flickstat/commit/58cc01fc0ce383b65a001e14c04e906aab8fa934).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - WC team analytics: drop the 'FC' fallback for single-word nations

#### [PR #119 — WC bracket: resolve the 8 best-third teams in the Round of 32](https://github.com/ARNAV2684/Flickstat/pull/119)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-28T13:36:20+05:30.
- **Recovered commit:** [`c68fb61e7088`](https://github.com/ARNAV2684/Flickstat/commit/c68fb61e708829c6bb8f1d6f4100fc2c192957a7).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC bracket: resolve the eight best-third teams in the Round of 32

#### [PR #120 — Revert direct-to-main fixtures-strip commit (re-doing via PR)](https://github.com/ARNAV2684/Flickstat/pull/120)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-28T14:11:05+05:30.
- **Recovered commit:** [`afbc8b040c5d`](https://github.com/ARNAV2684/Flickstat/commit/afbc8b040c5df42909ef7da149b75c8fd27b0ea6).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - Revert "WC home: resolve knockout teams in the Upcoming Fixtures / Recent Results strip"

### PRs #121–#160

#### [PR #121 — WC home: resolve knockout teams in Upcoming Fixtures / Recent Results](https://github.com/ARNAV2684/Flickstat/pull/121)

- **Status:** Merged (GitHub metadata; merge not reachable here).
- **Merge timestamp:** 2026-06-28T08:41:23Z.
- **Evidence note:** Historical knockout-team resolution; follow-up #123 explicitly landed the change. Individual merge is not reachable here.

#### [PR #122 — WC match page: resolve knockout teams (Germany vs Paraguay etc.)](https://github.com/ARNAV2684/Flickstat/pull/122)

- **Status:** Merged (GitHub metadata; merge not reachable here).
- **Merge timestamp:** 2026-06-28T08:41:43Z.
- **Evidence note:** Historical knockout-team resolution; follow-up #123 explicitly landed the change. Individual merge is not reachable here.

#### [PR #123 — WC: actually land knockout-team resolution on main (fixtures strip + match page)](https://github.com/ARNAV2684/Flickstat/pull/123)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-28T15:24:29+05:30.
- **Recovered commit:** [`02235a4f5992`](https://github.com/ARNAV2684/Flickstat/commit/02235a4f59926843b2d92bfaac6e3d82752fca4c).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - WC match page: resolve knockout teams (e.g. Germany vs Paraguay)
  - WC home: resolve knockout teams in the Upcoming Fixtures / Recent Results strip

#### [PR #124 — Vedant/worldcup](https://github.com/ARNAV2684/Flickstat/pull/124)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-29T18:04:02+05:30.
- **Recovered commit:** [`9b4d09cb05bf`](https://github.com/ARNAV2684/Flickstat/commit/9b4d09cb05bf8bab8a6a4314abad7618383121c8).
- **Changed-path footprint:** 12 paths; frontend: 11, supabase: 1.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: hero section loop showing live data + solving build errors
  - vedant/worldcup: player grade component UI fixes

#### [PR #125 — WC knockouts: resolve teams + bridge BSD in the backend (live/odds/correct dates)](https://github.com/ARNAV2684/Flickstat/pull/125)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-29T18:04:20+05:30.
- **Recovered commit:** [`a53addd5ff55`](https://github.com/ARNAV2684/Flickstat/commit/a53addd5ff551fed67df096c867ae107e784531a).
- **Changed-path footprint:** 3 paths; backend: 3.
- **Recovered non-merge change subjects:**
  - WC knockouts: keep prediction-game window kickoff in sync
  - WC knockouts: resolve teams + bridge BSD in the backend (live/odds/dates)

#### [PR #126 — WC: confirmed XI on pre-match page + formation-driven lineup placement](https://github.com/ARNAV2684/Flickstat/pull/126)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-29T18:04:38+05:30.
- **Recovered commit:** [`6031566b7f59`](https://github.com/ARNAV2684/Flickstat/commit/6031566b7f59d943fc5f8c540efb4f9fe1f0ff9c).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - WC: confirmed XI on the pre-match page + formation-driven lineup placement

#### [PR #127 — WC live: handle extra time + penalty shootouts in the relay](https://github.com/ARNAV2684/Flickstat/pull/127)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-30T18:54:45+05:30.
- **Recovered commit:** [`8d2813a42159`](https://github.com/ARNAV2684/Flickstat/commit/8d2813a4215995122a3764d9d8e58b32eddf2e0b).
- **Changed-path footprint:** 3 paths; backend: 1, frontend: 1, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC live region: show penalty shootout tally under the score
  - WC live: handle extra time + penalty shootouts in the relay

#### [PR #128 — WC post-match: handle extra time + penalty shootouts (header, timeline, xG, shot map)](https://github.com/ARNAV2684/Flickstat/pull/128)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-30T18:54:58+05:30.
- **Recovered commit:** [`b4f6d496c1d6`](https://github.com/ARNAV2684/Flickstat/commit/b4f6d496c1d6d08883933472a86758021cf48186).
- **Changed-path footprint:** 6 paths; frontend: 5, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC post-match: handle extra time + penalty shootouts

#### [PR #129 — Fix chance-creation heatmap channel label (was showing Right for left-dominant)](https://github.com/ARNAV2684/Flickstat/pull/129)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-30T18:55:11+05:30.
- **Recovered commit:** [`ab41b60b9c53`](https://github.com/ARNAV2684/Flickstat/commit/ab41b60b9c537713e985553305a313a8ef367404).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Fix chance-creation heatmap channel label (left vs right)

#### [PR #130 — Fix WC hero meta ticker overflow on mobile](https://github.com/ARNAV2684/Flickstat/pull/130)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-30T18:55:36+05:30.
- **Recovered commit:** [`62374207b9f5`](https://github.com/ARNAV2684/Flickstat/commit/62374207b9f552e3af8a6d26bf54f3f42cb14f38).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Fix WC hero ticker overflow on mobile

#### [PR #131 — WC lineups: fix mirrored (left/right flipped) player placement](https://github.com/ARNAV2684/Flickstat/pull/131)

- **Status:** Merged.
- **Merge timestamp:** 2026-06-30T21:50:20+05:30.
- **Recovered commit:** [`c56705c9f514`](https://github.com/ARNAV2684/Flickstat/commit/c56705c9f5140def7e3b6d581a579317f94bceae).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC lineups: fix mirrored player placement (left/right was flipped)

#### [PR #132 — Fix Flickstat Grade small-sample inflation + redesign grade card](https://github.com/ARNAV2684/Flickstat/pull/132)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-01T15:14:07+05:30.
- **Recovered commit:** [`4f5cc2f77393`](https://github.com/ARNAV2684/Flickstat/commit/4f5cc2f7739317a58dcf71c833c39a601a2037dd).
- **Changed-path footprint:** 3 paths; frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Fix Flickstat Grade small-sample inflation + redesign grade card

#### [PR #133 — WC pipeline: fix silent data-loss bug + eliminate redundant re-scraping](https://github.com/ARNAV2684/Flickstat/pull/133)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-01T16:37:49+05:30.
- **Recovered commit:** [`affd160f0edc`](https://github.com/ARNAV2684/Flickstat/commit/affd160f0edc1c9f8404736b50955e092fc1bd36).
- **Changed-path footprint:** 4 paths; backend: 4.
- **Recovered non-merge change subjects:**
  - WC pipeline: fix silent data-loss bug + eliminate redundant re-scraping

#### [PR #134 — WC hub: fixtures ticker, penalty-aware win badges, section reorder](https://github.com/ARNAV2684/Flickstat/pull/134)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-01T17:15:36+05:30.
- **Recovered commit:** [`38bcd00660b1`](https://github.com/ARNAV2684/Flickstat/commit/38bcd00660b1767832e75909315e3e2b39ea1dd3).
- **Changed-path footprint:** 8 paths; frontend: 8.
- **Recovered non-merge change subjects:**
  - WC hub: fixtures ticker, penalty-aware win badges, section reorder

#### [PR #135 — WC live page: teaser for full match breakdown after full time](https://github.com/ARNAV2684/Flickstat/pull/135)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-01T17:24:32+05:30.
- **Recovered commit:** [`d46aca8e9fd2`](https://github.com/ARNAV2684/Flickstat/commit/d46aca8e9fd2c09a8a2daca7758e81d291baeb3b).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC live page: teaser for full match breakdown after full time

#### [PR #136 — WC pre-match lineups: confirmed-only + redesign + player-bridge cleanup](https://github.com/ARNAV2684/Flickstat/pull/136)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-02T15:29:47+05:30.
- **Recovered commit:** [`e08d705f4a74`](https://github.com/ARNAV2684/Flickstat/commit/e08d705f4a7432a2c2b42fbc2c9921489313dd40).
- **Changed-path footprint:** 4 paths; backend: 1, frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC pre-match lineups: confirmed-only + redesign + player-bridge cleanup

#### [PR #137 — WC Flickstat Grade card: glass card, not solid black](https://github.com/ARNAV2684/Flickstat/pull/137)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-02T15:29:59+05:30.
- **Recovered commit:** [`ae02d8006f46`](https://github.com/ARNAV2684/Flickstat/commit/ae02d8006f463cc25e38aa09ef5b10dc9050d18a).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - WC Flickstat Grade card: glass card instead of solid black backdrop

#### [PR #138 — vedant/worldcup: ui and ux fixes+ changing size of shot map](https://github.com/ARNAV2684/Flickstat/pull/138)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-03T15:23:25+05:30.
- **Recovered commit:** [`c5eb985bd5ae`](https://github.com/ARNAV2684/Flickstat/commit/c5eb985bd5ae76d00075760bafc868c53f4ecade).
- **Changed-path footprint:** 6 paths; frontend: 6.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: ui and ux fixes+ changing size of shot map

#### [PR #139 — WC: extra-time goal score + header minute display fixes](https://github.com/ARNAV2684/Flickstat/pull/139)

- **Status:** Closed without merge.
- **Interpretation:** Closed/conflicted attempt; subsequent #140 carries related recovered fixes.

#### [PR #140 — WC pipeline perf fix + extra-time win detection (redo after PR #136 revert / #139 conflict)](https://github.com/ARNAV2684/Flickstat/pull/140)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-03T15:55:37+05:30.
- **Recovered commit:** [`c20ec67d233e`](https://github.com/ARNAV2684/Flickstat/commit/c20ec67d233ec2d22be32bcc7f7216e14fcf5e8e).
- **Changed-path footprint:** 7 paths; backend: 3, frontend: 4.
- **Recovered non-merge change subjects:**
  - Document the branch-protection + ET/penalty gotchas in CLAUDE.md
  - WC: re-implement Azeem's extra-time fixes (PR #139 closed, conflicted with Vedant's #138)
  - WC pipeline: re-apply perf fix (reverted by PR #136) + extra-time win detection

#### [PR #141 — WC live: capture penalty shootout result post-match + clean match header](https://github.com/ARNAV2684/Flickstat/pull/141)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-04T03:22:52+05:30.
- **Recovered commit:** [`6e77fee7a395`](https://github.com/ARNAV2684/Flickstat/commit/6e77fee7a3957d230bd06f59aceaaaa04c2cbc01).
- **Changed-path footprint:** 3 paths; backend: 2, frontend: 1.
- **Recovered non-merge change subjects:**
  - WC live: capture penalty shootout result post-match + clean match header

#### [PR #142 — Vedant/worldcup](https://github.com/ARNAV2684/Flickstat/pull/142)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-04T21:13:56+05:30.
- **Recovered commit:** [`48afad90f193`](https://github.com/ARNAV2684/Flickstat/commit/48afad90f193634d6ffdd135975ea62f675ad0be).
- **Changed-path footprint:** 25 paths; frontend: 25.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: season total section segmentation and hover feauture implemented
  - vedant/worldcup: changes on player profile page
  - vedant/worldcup: scroll issue resolved on players page
  - vedant/worldcup: custom cursor and hydration error suppression
  - vedant/worldcup: custom cursor changes

#### [PR #143 — WC: fix matches over-counting unused bench appearances](https://github.com/ARNAV2684/Flickstat/pull/143)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-04T22:00:42+05:30.
- **Recovered commit:** [`fede3d09c24d`](https://github.com/ARNAV2684/Flickstat/commit/fede3d09c24d22f1c1991a82cd1918d61d88eada).
- **Changed-path footprint:** 2 paths; frontend: 1, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC: fix "matches" over-counting unused bench appearances

#### [PR #144 — WC bracket: fix one-cycle team-advance lag + winner (W) badge](https://github.com/ARNAV2684/Flickstat/pull/144)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T01:58:56+05:30.
- **Recovered commit:** [`8f360e0cfa22`](https://github.com/ARNAV2684/Flickstat/commit/8f360e0cfa22cd557e97ae6d83ca23f9b66f2b70).
- **Changed-path footprint:** 9 paths; backend: 1, frontend: 8.
- **Recovered non-merge change subjects:**
  - WC bracket: fix one-cycle team-advance lag + winner (W) badge

#### [PR #145 — AdSense groundwork: script tag, ads.txt, privacy policy page](https://github.com/ARNAV2684/Flickstat/pull/145)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T02:35:30+05:30.
- **Recovered commit:** [`8a4d9cfa2122`](https://github.com/ARNAV2684/Flickstat/commit/8a4d9cfa21224630d8033b45b1bf298ef91ac2c9).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - AdSense groundwork: script tag, ads.txt, privacy policy page

#### [PR #146 — WC player page: per-match filter for goalkeeper save/sweeper maps](https://github.com/ARNAV2684/Flickstat/pull/146)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T02:18:34+05:30.
- **Recovered commit:** [`70794b279163`](https://github.com/ARNAV2684/Flickstat/commit/70794b279163e02109cc58853b28600e40814b00).
- **Changed-path footprint:** 5 paths; frontend: 5.
- **Recovered non-merge change subjects:**
  - WC player page: add per-match filter to goalkeeper save/sweeper maps

#### [PR #147 — WC hub: Top Performers now ranks by last-3-match form](https://github.com/ARNAV2684/Flickstat/pull/147)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T02:27:48+05:30.
- **Recovered commit:** [`36e8583dde3b`](https://github.com/ARNAV2684/Flickstat/commit/36e8583dde3b315ffedacccf789703065569efa1).
- **Changed-path footprint:** 4 paths; frontend: 3, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC hub: rename Tournament Top Performers to Top Performers, rank by last-3-match form

#### [PR #148 — Fix WC Top Performers: real totals + recency-eligible ranking](https://github.com/ARNAV2684/Flickstat/pull/148)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T11:26:35+05:30.
- **Recovered commit:** [`f4454b3bc8d8`](https://github.com/ARNAV2684/Flickstat/commit/f4454b3bc8d8eca47fb9ffb0c65bc413fc731530).
- **Changed-path footprint:** 3 paths; frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC Top Performers: fix stale headline stats and eligible-player recency

#### [PR #149 — Light/dark theme toggle + site-wide light-mode support](https://github.com/ARNAV2684/Flickstat/pull/149)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T16:38:56+05:30.
- **Recovered commit:** [`7c775a193737`](https://github.com/ARNAV2684/Flickstat/commit/7c775a1937372ad0d299d1ecf618bb0217e06711).
- **Changed-path footprint:** 180 paths; frontend: 180.
- **Recovered non-merge change subjects:**
  - WC fixtures ticker: theme the top marquee bar too
  - WC bracket: theme the zoom scrubber and edge fades
  - Contact Us modal + light-mode bug fixes from review
  - Add light/dark theme toggle with full site-wide light-mode support

#### [PR #150 — WC match shot map theming + move Contact button beside Search](https://github.com/ARNAV2684/Flickstat/pull/150)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T17:31:12+05:30.
- **Recovered commit:** [`feefc312297c`](https://github.com/ARNAV2684/Flickstat/commit/feefc312297c1a344dc2c45eaa21d31d8b2e338b).
- **Changed-path footprint:** 3 paths; frontend: 3.
- **Recovered non-merge change subjects:**
  - WC match shot map: theme the pitch + Contact button: move beside Search

#### [PR #151 — Vedant/worldcup](https://github.com/ARNAV2684/Flickstat/pull/151)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-05T21:34:40+05:30.
- **Recovered commit:** [`15384cfdef72`](https://github.com/ARNAV2684/Flickstat/commit/15384cfdef72c3d98914ed01a4bb02ab47cfa481).
- **Changed-path footprint:** 10 paths; frontend: 10.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: new upcoming match page changes
  - vedant/worldcup: setup to make new upcoming match components
  - vedant/worldcup:custom pointer issue resolved

#### [PR #152 — Top Performers: rank by matchday, not last-3-match form](https://github.com/ARNAV2684/Flickstat/pull/152)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-06T13:34:44+05:30.
- **Recovered commit:** [`7eb45dd4d8d4`](https://github.com/ARNAV2684/Flickstat/commit/7eb45dd4d8d4bf6c1c9b041fd7c5962ac7236c64).
- **Changed-path footprint:** 3 paths; frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Top Performers: rank by matchday, not last-3-match form

#### [PR #153 — WC: mplsoccer export — styled pass-network + player heatmap PNGs](https://github.com/ARNAV2684/Flickstat/pull/153)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-08T05:54:25+05:30.
- **Recovered commit:** [`8340053aea81`](https://github.com/ARNAV2684/Flickstat/commit/8340053aea8165d4bccad8d1b1594a49e1f4356c).
- **Changed-path footprint:** 7 paths; backend: 7.
- **Recovered non-merge change subjects:**
  - WC exports: styled pass-network + player heatmap PNGs (mplsoccer)
  - WC: one-off mplsoccer export for external analyst partnership

#### [PR #154 — WC pass network export: fix label spreading + add legend](https://github.com/ARNAV2684/Flickstat/pull/154)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-08T15:29:45+05:30.
- **Recovered commit:** [`f85ecc8f1518`](https://github.com/ARNAV2684/Flickstat/commit/f85ecc8f15189ade941d35dae62e4dba27472b2d).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - WC pass network export: add node/edge legend
  - WC pass network export: fix unreadable/over-eager label spreading

#### [PR #155 — WC: tournament-wide player comparison scatter plot](https://github.com/ARNAV2684/Flickstat/pull/155)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-10T02:33:40+05:30.
- **Recovered commit:** [`a97912d9d285`](https://github.com/ARNAV2684/Flickstat/commit/a97912d9d285bb71ab40eb76c89dd662c0a2d4e3).
- **Changed-path footprint:** 6 paths; frontend: 6.
- **Recovered non-merge change subjects:**
  - WC: tournament-wide player comparison scatter plot

#### [PR #156 — Featured match: penalty shootout tally + scorer lines (+ Top Performers 2-day window migration)](https://github.com/ARNAV2684/Flickstat/pull/156)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-10T03:41:17+05:30.
- **Recovered commit:** [`bda839747575`](https://github.com/ARNAV2684/Flickstat/commit/bda8397475757cb4fb55b8ccc50e0716ef1911b1).
- **Changed-path footprint:** 4 paths; frontend: 3, supabase: 1.
- **Recovered non-merge change subjects:**
  - Featured match: penalty shootout tally + scorer lines
  - Top Performers: widen ranking window to two matchdays

#### [PR #157 — Hub ticker: plain "did you know?" facts instead of analytics jargon](https://github.com/ARNAV2684/Flickstat/pull/157)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-10T03:56:05+05:30.
- **Recovered commit:** [`99fe2e0f4ea7`](https://github.com/ARNAV2684/Flickstat/commit/99fe2e0f4ea71660b27f2ce01d22e026acd0cca5).
- **Changed-path footprint:** 6 paths; frontend: 4, supabase: 2.
- **Recovered non-merge change subjects:**
  - Ticker: drop emojis, add quarterfinalist-scoped facts
  - Hub ticker: swap analytics jargon for plain "did you know?" facts

#### [PR #158 — Featured match: fix stale 1-1 score for ET-decided quarterfinal](https://github.com/ARNAV2684/Flickstat/pull/158)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-12T11:13:13+05:30.
- **Recovered commit:** [`17ffdc6649a2`](https://github.com/ARNAV2684/Flickstat/commit/17ffdc6649a23a900c308f4d503bc2a993940106).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Featured match: use static score once finished, not the live snapshot

#### [PR #159 — PWA banner: one-tap Install App on Android (capture prompt before hydration)](https://github.com/ARNAV2684/Flickstat/pull/159)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-13T19:50:35+05:30.
- **Recovered commit:** [`01eb4e3c56a3`](https://github.com/ARNAV2684/Flickstat/commit/01eb4e3c56a3918b7230ee38bb26e3005ce0c6bd).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - PWA banner: capture beforeinstallprompt before hydration

#### [PR #160 — vedant/worldcup: fuzzy logic + lineups bug fixed](https://github.com/ARNAV2684/Flickstat/pull/160)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-14T13:13:48+05:30.
- **Recovered commit:** [`ed67a450a08f`](https://github.com/ARNAV2684/Flickstat/commit/ed67a450a08ff9ffb32e5e76c593883502412f9c).
- **Changed-path footprint:** 4 paths; frontend: 3, supabase: 1.
- **Recovered non-merge change subjects:**
  - vedant/worldcup: fuzzy logic + lineups bug fixed

### PRs #161–#200

#### [PR #161 — WC: pressing analytics — PPDA, high press leaderboard, press percentile](https://github.com/ARNAV2684/Flickstat/pull/161)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-14T13:17:49+05:30.
- **Recovered commit:** [`d6d9968a6a52`](https://github.com/ARNAV2684/Flickstat/commit/d6d9968a6a526c6833ec3a1fdf2403197950c4c6).
- **Changed-path footprint:** 12 paths; frontend: 9, supabase: 3.
- **Recovered non-merge change subjects:**
  - WC: pressing analytics — PPDA, high press leaderboard, press percentile

#### [PR #162 — WC match recaps + homepage blurb: original content for AdSense fix](https://github.com/ARNAV2684/Flickstat/pull/162)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-16T11:51:24+05:30.
- **Recovered commit:** [`d05734621c2e`](https://github.com/ARNAV2684/Flickstat/commit/d05734621c2e383a722ac21f573dd873c5860635).
- **Changed-path footprint:** 7 paths; frontend: 6, supabase: 1.
- **Recovered non-merge change subjects:**
  - WC match recaps + homepage blurb: original content for AdSense fix

#### [PR #163 — Top Performers: rank by the latest match, not a day window](https://github.com/ARNAV2684/Flickstat/pull/163)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-16T11:51:43+05:30.
- **Recovered commit:** [`51884b463cb3`](https://github.com/ARNAV2684/Flickstat/commit/51884b463cb357bd16cdedb90e7898b4d10a09de).
- **Changed-path footprint:** 1 paths; supabase: 1.
- **Recovered non-merge change subjects:**
  - Top Performers: rank by the latest match, not a day window

#### [PR #164 — Collapsible recap cards + matchup accent + SF2 recap](https://github.com/ARNAV2684/Flickstat/pull/164)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-16T14:59:06+05:30.
- **Recovered commit:** [`1508008bbd61`](https://github.com/ARNAV2684/Flickstat/commit/1508008bbd61c03435e67bf25f2d3bd4d71f185e).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - Collapsible recap cards + matchup accent + SF2 content update

#### [PR #165 — Pass network: fix label overlap with box-based collision avoidance](https://github.com/ARNAV2684/Flickstat/pull/165)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-18T15:50:59+05:30.
- **Recovered commit:** [`868607558e92`](https://github.com/ARNAV2684/Flickstat/commit/868607558e92b66b3dc05545d013a3ee404ff205).
- **Changed-path footprint:** 2 paths; frontend: 2.
- **Recovered non-merge change subjects:**
  - Pass network: fix label overlap with box-based collision avoidance

#### [PR #166 — LLM-SEO: structured data, llms.txt, semantic tables, OG image](https://github.com/ARNAV2684/Flickstat/pull/166)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-20T02:16:03+05:30.
- **Recovered commit:** [`ef0cfeae83c4`](https://github.com/ARNAV2684/Flickstat/commit/ef0cfeae83c424bd2f88e56789b8d01b27e38441).
- **Changed-path footprint:** 10 paths; frontend: 10.
- **Recovered non-merge change subjects:**
  - LLM-SEO: structured data, llms.txt, semantic tables, OG image

#### [PR #167 — Fix navbar scroll overlap + Spain champion celebration toast](https://github.com/ARNAV2684/Flickstat/pull/167)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-20T04:23:13+05:30.
- **Recovered commit:** [`0f20b9262357`](https://github.com/ARNAV2684/Flickstat/commit/0f20b92623571d4e90794990fa22ed2d2b3516a6).
- **Changed-path footprint:** 7 paths; frontend: 7.
- **Recovered non-merge change subjects:**
  - Fix navbar overlap on scroll + Spain champion celebration toast

#### [PR #168 — Post-Final hub refresh: Spain champions hero, curated ticker, trophy …](https://github.com/ARNAV2684/Flickstat/pull/168)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-23T10:23:12+05:30.
- **Recovered commit:** [`8aea4f3692b2`](https://github.com/ARNAV2684/Flickstat/commit/8aea4f3692b21cdc0768c3589a241956f88a20b1).
- **Changed-path footprint:** 12 paths; frontend: 12.
- **Recovered non-merge change subjects:**
  - Post-Final hub refresh: Spain champions hero, curated ticker, trophy accent

#### [PR #169 — Club football (Premier League) mode: swap homepage, re-arm PL data, restore PL search](https://github.com/ARNAV2684/Flickstat/pull/169)

- **Status:** Merged.
- **Merge timestamp:** 2026-07-30T14:35:19+05:30.
- **Recovered commit:** [`e2a764acd322`](https://github.com/ARNAV2684/Flickstat/commit/e2a764acd32298cc6f0cc0d2075cc9cda41c7351).
- **Changed-path footprint:** 119 paths; frontend: 119.
- **Recovered non-merge change subjects:**
  - Restore Premier League player/club search; document kickoff checklist
  - Re-arm PL revalidation for club-football mode (Phase 2)
  - Swap homepage to club football; archive World Cup hub (Phase 1)
  - freezing worldcup + folder structure changes

#### [PR #170 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/170)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-12T22:45:12+05:30.
- **Recovered commit:** [`91c8f7a2012c`](https://github.com/ARNAV2684/Flickstat/commit/91c8f7a2012cd17f7a41d86ca33d6f6c31c5003c).
- **Changed-path footprint:** 15 paths; frontend: 15.
- **Recovered non-merge change subjects:**
  - club-football: filters on home page linked to dummy data
  - filter pill in hero section + ripple effect

#### [PR #171 — Restore World Cup hub as homepage; move club football to /leagues/premier-league](https://github.com/ARNAV2684/Flickstat/pull/171)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-14T12:08:40+05:30.
- **Recovered commit:** [`111724b7e794`](https://github.com/ARNAV2684/Flickstat/commit/111724b7e794e999da5ed8bc1435f9ad1007a7d5).
- **Changed-path footprint:** 14 paths; frontend: 14.
- **Recovered non-merge change subjects:**
  - Restore World Cup hub as homepage; move club football to /leagues/premier-league

#### [PR #172 — Sprint 0: multi-competition schema foundation](https://github.com/ARNAV2684/Flickstat/pull/172)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-17T19:03:30+05:30.
- **Recovered commit:** [`241a08bb2dde`](https://github.com/ARNAV2684/Flickstat/commit/241a08bb2dde375f68ffca75b593bc78179e235e).
- **Changed-path footprint:** 6 paths; backend: 1, supabase: 5.
- **Recovered non-merge change subjects:**
  - Record WhoScored URL verification in the competition registry
  - Sprint 0: multi-competition schema foundation

#### [PR #173 — Sprint 1: multi-competition scrapers + resolvers, and a latent club-id defect](https://github.com/ARNAV2684/Flickstat/pull/173)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-18T15:26:43+05:30.
- **Recovered commit:** [`551e485651fe`](https://github.com/ARNAV2684/Flickstat/commit/551e485651fee79e014c230eaffa9c2f87455589).
- **Changed-path footprint:** 11 paths; backend: 11.
- **Recovered non-merge change subjects:**
  - Sprint 1e/1f: resolvers write the competition dimension; pipeline threads it
  - Sprint 1b/1c: competition+season through the WhoScored and Understat scrapers
  - Sprint 1a: multi-competition Transfermarkt scraper + fix latent club-id corruption

#### [PR #174 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/174)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-21T00:09:24+05:30.
- **Recovered commit:** [`e72c1de879ea`](https://github.com/ARNAV2684/Flickstat/commit/e72c1de879ead2ea6391f1ac551592592c56e88e).
- **Changed-path footprint:** 14 paths; frontend: 14.
- **Recovered non-merge change subjects:**
  - key stats component fix + position card
  - player profile + svgs of all leagues

#### [PR #175 — Sprint 1g: WhoScored team ids + transfer-window support](https://github.com/ARNAV2684/Flickstat/pull/175)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-21T01:29:55+05:30.
- **Recovered commit:** [`e488ad855dbc`](https://github.com/ARNAV2684/Flickstat/commit/e488ad855dbc5c3916ae3857c504e921e0ada84f).
- **Changed-path footprint:** 4 paths; backend: 4.
- **Recovered non-merge change subjects:**
  - Transfer-window support: squad refresh mode + Phase 4a transfer detection
  - Sprint 1g: WhoScored team ids for all five leagues, verified end to end

#### [PR #176 — Sprint 2 groundwork: competitions drive the UI, Grades extended to club football](https://github.com/ARNAV2684/Flickstat/pull/176)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-21T01:30:25+05:30.
- **Recovered commit:** [`9f0508b55226`](https://github.com/ARNAV2684/Flickstat/commit/9f0508b552266c5e2bf3285cd989ed7f8444ac62).
- **Changed-path footprint:** 4 paths; frontend: 2, supabase: 2.
- **Recovered non-merge change subjects:**
  - Sprint 2 groundwork: competitions drive the UI, Grades extended to club football

#### [PR #177 — Stop the resolver inventing transfers from stale squad rows](https://github.com/ARNAV2684/Flickstat/pull/177)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-23T00:56:39+05:30.
- **Recovered commit:** [`afb28eb4ccb1`](https://github.com/ARNAV2684/Flickstat/commit/afb28eb4ccb18928f18c6a283cc9dabf6a75392b).
- **Changed-path footprint:** 5 paths; backend: 4, supabase: 1.
- **Recovered non-merge change subjects:**
  - Stop the resolver inventing transfers from stale squad rows

#### [PR #178 — Drive the leagues page and ticker from the competition registry](https://github.com/ARNAV2684/Flickstat/pull/178)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-23T16:58:04+05:30.
- **Recovered commit:** [`047da5feeccc`](https://github.com/ARNAV2684/Flickstat/commit/047da5feecccced17ee6924cc8ff68351f9f1f10).
- **Changed-path footprint:** 3 paths; frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Drive the leagues page and ticker from the competition registry

#### [PR #179 — Grade players against their own role, not a four-bucket approximation](https://github.com/ARNAV2684/Flickstat/pull/179)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-23T16:59:00+05:30.
- **Recovered commit:** [`9b781d8535be`](https://github.com/ARNAV2684/Flickstat/commit/9b781d8535beaf0bfffbfb618ca9265793a66526).
- **Changed-path footprint:** 10 paths; backend: 1, frontend: 6, supabase: 3.
- **Recovered non-merge change subjects:**
  - Derive the season to display instead of flagging it by hand
  - Grade players against their own role, not a four-bucket approximation

#### [PR #180 — Make the app multi-competition (and fix four live bugs on the way)](https://github.com/ARNAV2684/Flickstat/pull/180)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-23T18:20:13+05:30.
- **Recovered commit:** [`91e0230d165c`](https://github.com/ARNAV2684/Flickstat/commit/91e0230d165c164433b25892cb06dff8353cc5d7).
- **Changed-path footprint:** 33 paths; backend: 6, frontend: 11, supabase: 16.
- **Recovered non-merge change subjects:**
  - Put Flickstat Grades on the player page
  - Capture contract expiry from Transfermarkt
  - Make the leaderboards ask which competition
  - Make the match scrapers competition-aware and clear TM-001 from team ids
  - Give every competition a hub route
  - Stop the profile joins fanning out on a second season
  - Scope the hub RPCs to one competition-season

#### [PR #181 — La Liga ingestion: match resolver scoping, a false-positive Cloudflare detector, and the migrations behind them](https://github.com/ARNAV2684/Flickstat/pull/181)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-24T00:48:53+05:30.
- **Recovered commit:** [`ff062ebf096b`](https://github.com/ARNAV2684/Flickstat/commit/ff062ebf096b04737056176210a81b6394ec7b65).
- **Changed-path footprint:** 7 paths; backend: 4, supabase: 3.
- **Recovered non-merge change subjects:**
  - Stop reporting a Cloudflare block on pages that loaded fine
  - Record migrations 0071-0073 that were applied to production
  - Scope the match resolver to one competition
  - Load WhoScored pages the way UC mode intends
  - Sit through Cloudflare challenges instead of failing on the first check

#### [PR #182 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/182)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-24T00:49:13+05:30.
- **Recovered commit:** [`cb2c3cc83678`](https://github.com/ARNAV2684/Flickstat/commit/cb2c3cc836786e97fad18ef9405cee206fd429f1).
- **Changed-path footprint:** 14 paths; frontend: 13, supabase: 1.
- **Recovered non-merge change subjects:**
  - radar map UI changes
  - key number UI changes + median migration
  - radar chart UI changes for median in full mode
  - radar median overlay

#### [PR #183 — Stop step 9 creating a second canonical match for fixtures Understat already produced](https://github.com/ARNAV2684/Flickstat/pull/183)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-25T18:57:59+05:30.
- **Recovered commit:** [`549ed14ab1ac`](https://github.com/ARNAV2684/Flickstat/commit/549ed14ab1acb0feeea341f05d9dbf4ed50e981a).
- **Changed-path footprint:** 12 paths; backend: 7, supabase: 5.
- **Recovered non-merge change subjects:**
  - Drop an in-progress payload so the retry actually happens
  - Re-fetch a payload that was cached before kickoff
  - Refuse a lineup that has no starters
  - Scope the lineups scraper to the competition it was given
  - Backfill the 22 WhoScored scores from the cached payloads
  - Read the score from the cached payload, not from read_events
  - Check whether the player already exists before creating them
  - Merge 34 duplicate canonical players
  - Treat a match as done only once it has a score
  - Keep the OwnGoal qualifier instead of discarding it
  - Take the score from WhoScored, fall back to Understat
  - Scope the daily pipeline to the competition it was invoked for
  - Stop scraping when the browser has died
  - Count the scores filled on the already-mapped path
  - Adopt the existing canonical match instead of duplicating it

#### [PR #184 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/184)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-28T00:33:01+05:30.
- **Recovered commit:** [`49afd841e6d7`](https://github.com/ARNAV2684/Flickstat/commit/49afd841e6d7c45dbd068167e8d54c23e0b63467).
- **Changed-path footprint:** 12 paths; frontend: 11, supabase: 1.
- **Recovered non-merge change subjects:**
  - league data is now linked to the componenets(fixtures+top performers)
  - xg migration + recent and upcoming fixtures section UI updated
  - league filter UI fix
  - fixes
  - fixes for PL stats carousel component
  - bento grid design for the top performers section

#### [PR #185 — Fix La Liga's missing league table, and lock down team_analytics_cache](https://github.com/ARNAV2684/Flickstat/pull/185)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-28T16:51:01+05:30.
- **Recovered commit:** [`7f8e35ecb401`](https://github.com/ARNAV2684/Flickstat/commit/7f8e35ecb401928c858c8da14e0e0f5bcf917194).
- **Changed-path footprint:** 15 paths; backend: 2, frontend: 7, supabase: 6.
- **Recovered non-merge change subjects:**
  - Stop the league hub timing out during build
  - Read the league filter's registry from the database
  - Give players their current club back, and keep it true
  - Lock down team_analytics_cache and clear the 0053 collision
  - Give La Liga's clubs their WhoScored and Understat names

#### [PR #186 — Maintenance notice, and cut the placeholder leagues from the product](https://github.com/ARNAV2684/Flickstat/pull/186)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-28T17:04:59+05:30.
- **Recovered commit:** [`d3cd44fc3408`](https://github.com/ARNAV2684/Flickstat/commit/d3cd44fc34086dbf34f655274f8973c81135f71e).
- **Changed-path footprint:** 18 paths; frontend: 18.
- **Recovered non-merge change subjects:**
  - Maintenance notice, and cut the placeholder leagues from the product

#### [PR #187 — Document the bot protection nobody can see from the code](https://github.com/ARNAV2684/Flickstat/pull/187)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-28T17:25:11+05:30.
- **Recovered commit:** [`3fa63963c929`](https://github.com/ARNAV2684/Flickstat/commit/3fa63963c9295be265d3790a384a522dfc889363).
- **Changed-path footprint:** 3 paths; backend: 1, docs: 1, frontend: 1.
- **Recovered non-merge change subjects:**
  - Document the bot protection nobody can see from the code

#### [PR #188 — Restore prerendering of the league hubs](https://github.com/ARNAV2684/Flickstat/pull/188)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-28T17:25:39+05:30.
- **Recovered commit:** [`5947cc319944`](https://github.com/ARNAV2684/Flickstat/commit/5947cc3199441a6498fe08321850ce1f16fbbb0c).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Restore prerendering of the league hubs

#### [PR #189 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/189)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-29T17:17:37+05:30.
- **Recovered commit:** [`e9b598885c0a`](https://github.com/ARNAV2684/Flickstat/commit/e9b598885c0a4bd2e2bd18a151987f226c202d5d).
- **Changed-path footprint:** 12 paths; frontend: 12.
- **Recovered non-merge change subjects:**
  - skeleton state for loading and league switch
  - fixes
  - xg performance + fixture section gradient updated
  - goldenboot+ xg splits table UI changes
  - flickstat grades component

#### [PR #190 — Kickoff times, and a season for the player page](https://github.com/ARNAV2684/Flickstat/pull/190)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-30T15:56:55+05:30.
- **Recovered commit:** [`9ff8d510d431`](https://github.com/ARNAV2684/Flickstat/commit/9ff8d510d43162d7611207a8a6dda256f3cd9495).
- **Changed-path footprint:** 20 paths; backend: 3, frontend: 9, supabase: 8.
- **Recovered non-merge change subjects:**
  - Give the player page a season, and a way to change it
  - Scope the player page to one season
  - Keep the kickoff time we have always been throwing away

#### [PR #191 — Azeem/team season scope](https://github.com/ARNAV2684/Flickstat/pull/191)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-30T15:57:10+05:30.
- **Recovered commit:** [`766e233328a5`](https://github.com/ARNAV2684/Flickstat/commit/766e233328a5ea514a3735104818b24b68814265).
- **Changed-path footprint:** 10 paths; frontend: 6, supabase: 4.
- **Recovered non-merge change subjects:**
  - team analytics migration + frontend connection with backend
  - team page season scoping backend changes

#### [PR #192 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/192)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-30T16:16:46+05:30.
- **Recovered commit:** [`dd1ae9e80576`](https://github.com/ARNAV2684/Flickstat/commit/dd1ae9e80576b72844767ffcd1f61beed1045de0).
- **Changed-path footprint:** 17 paths; frontend: 17.
- **Recovered non-merge change subjects:**
  - Track the requested league in state, not a ref read during render
  - rough fpl page
  - league accent added to all components
  - league based theme UI on homepage
  - filter selection and pathName bug fixed
  - fixes  in home-content gradeSeason
  - UI components + tailwind classes for league colours

#### [PR #193 — Show the maintenance notice on every page load](https://github.com/ARNAV2684/Flickstat/pull/193)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-30T16:30:20+05:30.
- **Recovered commit:** [`9a019afd37b2`](https://github.com/ARNAV2684/Flickstat/commit/9a019afd37b24cb5ba8820ad88506b7e669d6343).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - Show the maintenance notice on every page load

#### [PR #194 — 2026/27 enrichment: crests for La Liga and the promoted three, photos for both leagues](https://github.com/ARNAV2684/Flickstat/pull/194)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T00:44:10+05:30.
- **Recovered commit:** [`c522e2877f46`](https://github.com/ARNAV2684/Flickstat/commit/c522e2877f46673fdd2c1db18d96a1766636998a).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Let enrichment see leagues other than the Premier League

#### [PR #195 — Club football takes the home page: leagues at /, Unknowns named, switching made fast](https://github.com/ARNAV2684/Flickstat/pull/195)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T00:44:38+05:30.
- **Recovered commit:** [`cfc6158bd0c4`](https://github.com/ARNAV2684/Flickstat/commit/cfc6158bd0c4eb6ae01fcd76209651a81b2b5e5f).
- **Changed-path footprint:** 25 paths; backend: 1, frontend: 21, supabase: 3.
- **Recovered non-merge change subjects:**
  - Ask the database for the DISTINCT instead of downloading the table
  - Put crests on the home page filter instead of PL and LAL
  - Open FlickStat on the user's league, chosen at onboarding
  - Give the matches calendar both leagues and a filter
  - Rebuild the bottom nav around club football, and drop the banner
  - Make the leagues the home page, and give the World Cup its own
  - Make switching league fast instead of caching around a slow query
  - Give the Unknowns their names back, and stop the pitch scrambling players

#### [PR #196 — Make a half-finished squad scrape say so, and a dry run mean something](https://github.com/ARNAV2684/Flickstat/pull/196)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T01:12:51+05:30.
- **Recovered commit:** [`b44c14da0fb2`](https://github.com/ARNAV2684/Flickstat/commit/b44c14da0fb2ac4b76ef153ada555b42845ac4c1).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - Make a half-finished squad scrape say so, and a dry run mean something

#### [PR #197 — Scope team analytics and player stats to one competition-season](https://github.com/ARNAV2684/Flickstat/pull/197)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T17:31:41+05:30.
- **Recovered commit:** [`0e248ba4b50b`](https://github.com/ARNAV2684/Flickstat/commit/0e248ba4b50b7389e6e7fe676b36cb273584e6fd).
- **Changed-path footprint:** 10 paths; frontend: 6, supabase: 4.
- **Recovered non-merge change subjects:**
  - Stop calling three relegated clubs Premier League clubs
  - Let the team page say which league and season it is showing
  - Make the season toggle change the numbers it sits above
  - Scope the team comparison panels to one competition-season

#### [PR #198 — Per-league scheduled pipelines (EPL + La Liga), with the WC resume-check windowing ported](https://github.com/ARNAV2684/Flickstat/pull/198)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T17:32:37+05:30.
- **Recovered commit:** [`d1eb5f3e0393`](https://github.com/ARNAV2684/Flickstat/commit/d1eb5f3e039389d015e673d879537c371b684825).
- **Changed-path footprint:** 6 paths; .github: 4, backend: 2.
- **Recovered non-merge change subjects:**
  - Per-league scheduled pipelines, and bound the two resume checks that still scan

#### [PR #199 — Make the season player scatter appear on the league hubs](https://github.com/ARNAV2684/Flickstat/pull/199)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T18:15:32+05:30.
- **Recovered commit:** [`3731dfaad7b2`](https://github.com/ARNAV2684/Flickstat/commit/3731dfaad7b26b4c8457892b099afb3eb12d9b31).
- **Changed-path footprint:** 3 paths; frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Make the season scatter appear on the league hubs

#### [PR #200 — Stop the resolver merging two people who share a run of letters](https://github.com/ARNAV2684/Flickstat/pull/200)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T18:16:01+05:30.
- **Recovered commit:** [`4f8f7da4538b`](https://github.com/ARNAV2684/Flickstat/commit/4f8f7da4538bcc803a8c22bb5af29ff50b34090a).
- **Changed-path footprint:** 3 paths; backend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Stop the resolver merging two people who share a run of letters

### PRs #201–#245

#### [PR #201 — Size the lineups resume window from fixture density, not the WC number](https://github.com/ARNAV2684/Flickstat/pull/201)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T18:59:40+05:30.
- **Recovered commit:** [`2aef3007be4e`](https://github.com/ARNAV2684/Flickstat/commit/2aef3007be4ed8b8de7d6f58c53de03168ed0aab).
- **Changed-path footprint:** 2 paths; .github: 1, backend: 1.
- **Recovered non-merge change subjects:**
  - Size the lineups resume window from fixture density, not the WC number

#### [PR #202 — Scrape lineups before resolving players, not after](https://github.com/ARNAV2684/Flickstat/pull/202)

- **Status:** Merged.
- **Merge timestamp:** 2026-08-31T19:10:51+05:30.
- **Recovered commit:** [`819c46e72c69`](https://github.com/ARNAV2684/Flickstat/commit/819c46e72c697108317ce2f4a1722e00f94aae87).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Scrape lineups before resolving players, not after

#### [PR #203 — Sync the two navs, fix stale season labels, and fill the hub's dead space](https://github.com/ARNAV2684/Flickstat/pull/203)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-02T23:25:44+05:30.
- **Recovered commit:** [`5e2bcb4142a8`](https://github.com/ARNAV2684/Flickstat/commit/5e2bcb4142a8542539c3701dddc6604539484061).
- **Changed-path footprint:** 14 paths; frontend: 14.
- **Recovered non-merge change subjects:**
  - Fill the hub's two dead spaces: the ticker and the hero band
  - Mirror the fixture crests around the score on a team page
  - Show the season each analytics panel is actually for
  - Give the two navs one item list instead of two copies

#### [PR #204 — Stop scraped matches being stranded: resume cutoff and rejected payloads](https://github.com/ARNAV2684/Flickstat/pull/204)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-02T23:30:26+05:30.
- **Recovered commit:** [`63f4ebfb92ad`](https://github.com/ARNAV2684/Flickstat/commit/63f4ebfb92adc01351c415c151be4663c1c9a46b).
- **Changed-path footprint:** 3 paths; backend: 3.
- **Recovered non-merge change subjects:**
  - Stop the resume cutoff burying every gap behind it
  - Delete a rejected payload on every path, not just one

#### [PR #205 — Unmirror the shot maps](https://github.com/ARNAV2684/Flickstat/pull/205)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-02T23:30:52+05:30.
- **Recovered commit:** [`d5bbbcb0842e`](https://github.com/ARNAV2684/Flickstat/commit/d5bbbcb0842e00b49409a63bfa670f7c99de9f54).
- **Changed-path footprint:** 4 paths; frontend: 4.
- **Recovered non-merge change subjects:**
  - Unmirror the shot maps

#### [PR #206 — Reach every league from the compare flow, and stop the page mislabelling itself](https://github.com/ARNAV2684/Flickstat/pull/206)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-04T11:35:43+05:30.
- **Recovered commit:** [`595c1cc38df2`](https://github.com/ARNAV2684/Flickstat/commit/595c1cc38df2c5b8a4ce0ea31a898629cca4d54b).
- **Changed-path footprint:** 8 paths; frontend: 8.
- **Recovered non-merge change subjects:**
  - Name the actual competition-season on the compare page
  - Gate the compare radar on season-scoped minutes
  - Let the compare flow reach players from every league

#### [PR #207 — FPL foundation: daily ingest, change history, identity bridge and weekly gameweek sweep](https://github.com/ARNAV2684/Flickstat/pull/207)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-04T11:36:09+05:30.
- **Recovered commit:** [`8ffda1c690ef`](https://github.com/ARNAV2684/Flickstat/commit/8ffda1c690efc676e4de7bea0bd1442d8524d3b3).
- **Changed-path footprint:** 12 paths; .github: 2, backend: 7, supabase: 3.
- **Recovered non-merge change subjects:**
  - Add the weekly FPL per-gameweek and past-season history sweep
  - Capture the FPL history that latest-state was silently discarding
  - Fall back when CI defines FPL_BASE_URL as an empty string
  - Add the FPL data foundation: daily ingest + identity bridge

#### [PR #208 — Restore the player bio that four clubs were silently missing](https://github.com/ARNAV2684/Flickstat/pull/208)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-04T23:17:00+05:30.
- **Recovered commit:** [`153be57ce9cd`](https://github.com/ARNAV2684/Flickstat/commit/153be57ce9cd9587e74ad603bd6b0af9c6fafcf3).
- **Changed-path footprint:** 4 paths; backend: 1, frontend: 3.
- **Recovered non-merge change subjects:**
  - Restore the player bio that four clubs were silently missing

#### [PR #209 — FPL phase 2: match bridge, read layer, frontend handoff — plus three gaps closed](https://github.com/ARNAV2684/Flickstat/pull/209)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-05T19:34:39+05:30.
- **Recovered commit:** [`cfd2a9bc54ff`](https://github.com/ARNAV2684/Flickstat/commit/cfd2a9bc54ff6bdf149635b3ab95ca0687d7a2db).
- **Changed-path footprint:** 13 paths; .github: 1, backend: 7, frontend: 2, supabase: 3.
- **Recovered non-merge change subjects:**
  - Actually persist bio_attempted_at, and reformat the resume query
  - Close three gaps left open in the FPL work
  - Hand the FPL backend over: player pool, frontend queries, handoff brief
  - Add the FPL read layer so a page can render any of this
  - Bridge FPL fixtures onto canonical matches
  - Refresh the site after the FPL pipeline runs

#### [PR #210 — One percentile threshold that rises with the season, plus contract expiry on the player profile](https://github.com/ARNAV2684/Flickstat/pull/210)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-05T19:35:28+05:30.
- **Recovered commit:** [`a5f73189e77a`](https://github.com/ARNAV2684/Flickstat/commit/a5f73189e77a6aea1b579283d2000ff2403228ce).
- **Changed-path footprint:** 19 paths; backend: 1, frontend: 13, supabase: 5.
- **Recovered non-merge change subjects:**
  - Add contract expiry to the player profile, and stop stats implying a club
  - Let the minutes floor rise with the season instead of being remembered
  - One percentile threshold across both leagues, and no borrowed grades

#### [PR #211 — Vedant/club football](https://github.com/ARNAV2684/Flickstat/pull/211)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-06T10:58:24+05:30.
- **Recovered commit:** [`e38f3c702885`](https://github.com/ARNAV2684/Flickstat/commit/e38f3c70288530cfdc8d24bb2b27775c85026f56).
- **Changed-path footprint:** 48 paths; backend: 11, frontend: 33, supabase: 4.
- **Recovered non-merge change subjects:**
  - adding points in UI for fpl player card
  - integrating live points feature for fpl
  - wiring error state on the routes + refresh upon deadline state
  - retry,error states + player card UI changes
  - fix
  - making new fpl components + wiring them onto the route
  - redesigning pitch component for including the bench players
  - adding /fanatsy/team route to proxy + changing the layout
  - refining cache logics
  - chip state + squad summary + manager history from fpl apis
  - team code resolution between api and DB + migration
  - fpl services
  - defining response shapes for fpl apis
  - defining functions per URL on the fpl endpoints
  - defining timeouts,status handling and retries
  - fpl pitch with flickstat branding + fpl read from DB queries
  - middleware updates + fantasy connection to backend
  - migration + /fantasy/connect api route + UI fixes on fantasy route
  - services and master for fpl

#### [PR #212 — TheSportsDB: match players inside their club squad, and size the delay to the paid plan](https://github.com/ARNAV2684/Flickstat/pull/212)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-06T21:41:27+05:30.
- **Recovered commit:** [`65fa06cc26bd`](https://github.com/ARNAV2684/Flickstat/commit/65fa06cc26bd6cb323db287fb43f9421e1ff3d7f).
- **Changed-path footprint:** 2 paths; backend: 2.
- **Recovered non-merge change subjects:**
  - Match players inside their club squad, not by global name search
  - Size the TheSportsDB delay to the paid plan

#### [PR #213 — Vedant/fpl wiring](https://github.com/ARNAV2684/Flickstat/pull/213)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-06T21:44:59+05:30.
- **Recovered commit:** [`21f029f950ea`](https://github.com/ARNAV2684/Flickstat/commit/21f029f950ea998447ba4233a0077967fb30cce7).
- **Changed-path footprint:** 12 paths; frontend: 11, root: 1.
- **Recovered non-merge change subjects:**
  - fpl api reference document
  - FplTransfer componenet wiring to the UI and the component
  - get transfers according to gameweek services
  - fpl gameweek switcher component wiring to frontend
  - gameweek switching services
  - player card UI changes

#### [PR #214 — Vedant/fpl wiring](https://github.com/ARNAV2684/Flickstat/pull/214)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-09T08:21:39+05:30.
- **Recovered commit:** [`d09ba3ae5124`](https://github.com/ARNAV2684/Flickstat/commit/d09ba3ae5124c0983531947bdb4e9671d797ed7e).
- **Changed-path footprint:** 18 paths; backend: 1, frontend: 15, supabase: 2.
- **Recovered non-merge change subjects:**
  - Replacemenet table UI + line graphs + strech steps components
  - fpl cards selection UI + disaabled state
  - Definging strech steps for better planning
  - query workthrough for geting the replacement data
  - get player data by element ids migration
  - updating the scrapers + element id migration
  - fixing router refresh bug
  - fixing the redirection bug after successful saving of manager id in the DB

#### [PR #215 — Stop the nightly cache refresh timing out](https://github.com/ARNAV2684/Flickstat/pull/215)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-09T08:22:04+05:30.
- **Recovered commit:** [`afcfbdfa91db`](https://github.com/ARNAV2684/Flickstat/commit/afcfbdfa91dbc15a07ce5d83ccaad7832850ddf0).
- **Changed-path footprint:** 3 paths; backend: 1, supabase: 2.
- **Recovered non-merge change subjects:**
  - Stop the nightly cache refresh timing out

#### [PR #216 — Fix Grades 404s, merge duplicate players, and match roster players without a DOB](https://github.com/ARNAV2684/Flickstat/pull/216)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-09T08:22:48+05:30.
- **Recovered commit:** [`6a2c97767c0a`](https://github.com/ARNAV2684/Flickstat/commit/6a2c97767c0ae04a1b48c7e6eae7a04bd2debc1b).
- **Changed-path footprint:** 3 paths; backend: 1, supabase: 2.
- **Recovered non-merge change subjects:**
  - Merge seven footballers who existed twice in `players`
  - Fix Flickstat Grades linking to /player/<name with spaces>
  - Match roster players by name when we have no date of birth

#### [PR #217 — Stop the resolver creating players that can never be adopted](https://github.com/ARNAV2684/Flickstat/pull/217)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-09T08:23:16+05:30.
- **Recovered commit:** [`f535b64e74d8`](https://github.com/ARNAV2684/Flickstat/commit/f535b64e74d87e024777ddc28db3fed9e73fe2ec).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - Stop Understat and WhoScored minting players that can never be adopted

#### [PR #218 — Stop the resolver writing aliases it will later mistake for evidence](https://github.com/ARNAV2684/Flickstat/pull/218)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-11T06:54:57+05:30.
- **Recovered commit:** [`c77c5294d5b4`](https://github.com/ARNAV2684/Flickstat/commit/c77c5294d5b4b1720ae1dea923857e36ddb4df6e).
- **Changed-path footprint:** 2 paths; backend: 1, supabase: 1.
- **Recovered non-merge change subjects:**
  - Remove the aliases that kept regenerating two wrong mappings
  - Only let a dob-corroborated match mint an alias

#### [PR #219 — Vedant/fpl wiring](https://github.com/ARNAV2684/Flickstat/pull/219)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-11T06:59:35+05:30.
- **Recovered commit:** [`b1ebf2900a31`](https://github.com/ARNAV2684/Flickstat/commit/b1ebf2900a31d3807b0929d1246f10ebcf4cdc7b).
- **Changed-path footprint:** 20 paths; frontend: 19, supabase: 1.
- **Recovered non-merge change subjects:**
  - UI reallignment on /fantasy
  - wiring the api chnages to the frontend
  - query changes for lazy loading getting the first 20 players
  - migration for lazy fpl replacment loading
  - routing fixes on the fantasy route
  - usuing useState instead of passing the player id in query params

#### [PR #220 — Vedant/fpl wiring](https://github.com/ARNAV2684/Flickstat/pull/220)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-13T13:25:38+05:30.
- **Recovered commit:** [`c8357aea6a14`](https://github.com/ARNAV2684/Flickstat/commit/c8357aea6a141d83ac1d27bafd55c149710da90d).
- **Changed-path footprint:** 20 paths; frontend: 20.
- **Recovered non-merge change subjects:**
  - fixing UI for the dossier section
  - showing next 5 fixtures now in replacements table
  - introducing auto scroll to the replacements selction
  - wiring the dossier components onto the fantasy page + inroducting the compact variant for gameweek panel
  - dossier components linking to the services
  - extracting price deltas into metrics and cells components
  - fpl dossier queries

#### [PR #221 — perf: faster scorers/scatter/team analytics queries + next/image for photos and badges](https://github.com/ARNAV2684/Flickstat/pull/221)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-14T09:27:53+05:30.
- **Recovered commit:** [`c84ec906eba2`](https://github.com/ARNAV2684/Flickstat/commit/c84ec906eba2ee4470c6b14c70a854a3f34884db).
- **Changed-path footprint:** 16 paths; frontend: 13, supabase: 3.
- **Recovered non-merge change subjects:**
  - perf(db): drop 12-hour TTL on team_analytics_cache
  - perf(images): serve player photos and club badges through next/image
  - perf(db): index events by type; stop scorers/scatter re-scanning profile views

#### [PR #222 — Vedant/fpl wiring](https://github.com/ARNAV2684/Flickstat/pull/222)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-14T09:28:22+05:30.
- **Recovered commit:** [`216710ab00c7`](https://github.com/ARNAV2684/Flickstat/commit/216710ab00c70cfd2d8874a28bcbf853f06a56bd).
- **Changed-path footprint:** 25 paths; frontend: 25.
- **Recovered non-merge change subjects:**
  - introducing swipe down gestures for mobile
  - rendering the replacements table on the whole mobile screen
  - replacement drawer component on mobile
  - wiring the player modal on selection
  - browser pass for mobile view
  - mobile view compoenents + media queries
  - changing fanatsy page layout + introducing variants for shinkable components + UI fixes

#### [PR #223 — fix(tsdb): stop borrowing photos from unrelated same-name players (UFC fighter on António Silva)](https://github.com/ARNAV2684/Flickstat/pull/223)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-19T00:51:59+05:30.
- **Recovered commit:** [`44b1fc0af822`](https://github.com/ARNAV2684/Flickstat/commit/44b1fc0af822596be42887d9ccfb14c2c041538c).
- **Changed-path footprint:** 1 paths; backend: 1.
- **Recovered non-merge change subjects:**
  - fix(tsdb): only borrow a retired stub's photo from a corroborated twin

#### [PR #224 — fix(revalidate): show fresh match data on first visit after a pipeline run](https://github.com/ARNAV2684/Flickstat/pull/224)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-19T00:54:30+05:30.
- **Recovered commit:** [`793dfa3f7d58`](https://github.com/ARNAV2684/Flickstat/commit/793dfa3f7d583d255fc19485abaac3c3cd9b343f).
- **Changed-path footprint:** 1 paths; frontend: 1.
- **Recovered non-merge change subjects:**
  - fix(revalidate): expire tagged pages immediately after a pipeline run

#### [PR #225 — fix(ui): mobile scorer list + OG chip, correct Last-5 opponents, La Liga match badges](https://github.com/ARNAV2684/Flickstat/pull/225)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-19T00:55:04+05:30.
- **Recovered commit:** [`63214c9ba70d`](https://github.com/ARNAV2684/Flickstat/commit/63214c9ba70dea44218b03ea9ae9898bbb88ff0e).
- **Changed-path footprint:** 9 paths; frontend: 8, supabase: 1.
- **Recovered non-merge change subjects:**
  - fix(ui): mobile scorer list, Last-5 opponents, La Liga match badges

#### [PR #226 — feat(compare): FPL head-to-head band — form, fixtures by position, club context](https://github.com/ARNAV2684/Flickstat/pull/226)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-19T00:55:35+05:30.
- **Recovered commit:** [`78e177c7cdf9`](https://github.com/ARNAV2684/Flickstat/commit/78e177c7cdf9a0fd4d195ec7a68acb40b7b47fc1).
- **Changed-path footprint:** 14 paths; frontend: 12, supabase: 2.
- **Recovered non-merge change subjects:**
  - feat(compare): FPL band — share as image, phone check, screen-reader pass
  - feat(compare): Blocks D/E/F — FPL-only detail rows, collapsed
  - feat(compare): Block A — form, gameweek by gameweek
  - feat(db): get_fpl_player_gw_history — per-gameweek rows for the form block
  - feat(compare): Block B — fixtures read through each player's own position
  - feat(compare): Block C — the club behind each player
  - feat(compare): the FPL band's gate and header block
  - feat(compare): FPL lookups + the pair query behind the head-to-head band

#### [PR #227 — feat(fantasy): live-data carousel replaces the "being built" page](https://github.com/ARNAV2684/Flickstat/pull/227)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-25T00:52:42+05:30.
- **Recovered commit:** [`574ffdbb1611`](https://github.com/ARNAV2684/Flickstat/commit/574ffdbb1611ff911a8f83017099ef61eb5660ea).
- **Changed-path footprint:** 9 paths; frontend: 9.
- **Recovered non-merge change subjects:**
  - feat(fantasy): replace the "being built" page with a live carousel

#### [PR #228 — Match Momentum: territory tide, plus the build fixes it took to ship it](https://github.com/ARNAV2684/Flickstat/pull/228)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-25T00:53:08+05:30.
- **Recovered commit:** [`dd406e0883e7`](https://github.com/ARNAV2684/Flickstat/commit/dd406e0883e751d8eaa490e1044b67af7a904d09).
- **Changed-path footprint:** 11 paths; frontend: 9, supabase: 2.
- **Recovered non-merge change subjects:**
  - Build: the prerender failures were Nano compute, not our queries
  - DB: flatten the query tail that was failing builds
  - Build: stop a full prerender from swamping the database
  - Match momentum: replace the bar chart with the territory tide

#### [PR #229 — Link-first sharing: addressable cards, preview images, and room for the share button](https://github.com/ARNAV2684/Flickstat/pull/229)

- **Status:** Merged.
- **Merge timestamp:** 2026-09-27T13:14:26+05:30.
- **Recovered commit:** [`e204fe3da071`](https://github.com/ARNAV2684/Flickstat/commit/e204fe3da07147feaabd28012e7ef75cd9697631).
- **Changed-path footprint:** 17 paths; frontend: 17.
- **Recovered non-merge change subjects:**
  - Sharing: give the share button room inside the card
  - Sharing: send the link, not a screenshot of the page

#### [PR #230 — Vedant/fpl player profile](https://github.com/ARNAV2684/Flickstat/pull/230)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-04T15:53:05+05:30.
- **Recovered commit:** [`728c37f26aeb`](https://github.com/ARNAV2684/Flickstat/commit/728c37f26aeb819d5a084fbbf1159a46bec98871).
- **Changed-path footprint:** 9 paths; frontend: 8, supabase: 1.
- **Recovered non-merge change subjects:**
  - Wiring components into a panel and then onto the page
  - FPL components for player profile page
  - FPL dossier fixes + connecting the metric source
  - FPL player profile queries setup
  - fpl defcon hit migration for player profile

#### [PR #231 — Pass receivers: infer at ingest, hand the pass map two fields](https://github.com/ARNAV2684/Flickstat/pull/231)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-04T15:53:45+05:30.
- **Recovered commit:** [`4e9502523ce9`](https://github.com/ARNAV2684/Flickstat/commit/4e9502523ce99881230941e01c8f0c5a71a90a5b).
- **Changed-path footprint:** 4 paths; backend: 1, frontend: 1, supabase: 2.
- **Recovered non-merge change subjects:**
  - Pass receivers: infer at ingest, hand the frontend two fields

#### [PR #232 — Vedant/player profile changes](https://github.com/ARNAV2684/Flickstat/pull/232)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-04T15:54:37+05:30.
- **Recovered commit:** [`057fbe0be82a`](https://github.com/ARNAV2684/Flickstat/commit/057fbe0be82a5499f12bdd4f8cd5531f0826a6a0).
- **Changed-path footprint:** 35 paths; frontend: 35.
- **Recovered non-merge change subjects:**
  - Zoom functionality for heatmap+ Heatmap component player profile UI changes
  - contested flags to defensive actions
  - Zone grid heatmap component on player profile
  - Wiring scrollfade to filter sections
  - Minor UI fixes
  - Scroll fade component + defensive actions UI redesign
  - Navbar changes
  - Pass map and shot map component svg fixes
  - Making seperate pass map mobile component
  - Pass map component redesign
  - Shot map logic fix + svgs

#### [PR #233 — Vedant/player profile changes](https://github.com/ARNAV2684/Flickstat/pull/233)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-06T16:16:25+05:30.
- **Recovered commit:** [`0f35adae9764`](https://github.com/ARNAV2684/Flickstat/commit/0f35adae9764d468ac38dc6c96193337edd45d64).
- **Changed-path footprint:** 12 paths; frontend: 11, supabase: 1.
- **Recovered non-merge change subjects:**
  - fixes
  - Wiring recent searches into the search item row and search modal
  - changing the limit to 7 + saving teh recent searches
  - recent searches migration
  - Custom pointer off
  - UI fixes in the search modal and pill
  - Wiring search function to the navbar + search modal for Desktop
  - Desktop search bar component

#### [PR #234 — Vedant/home page switcher](https://github.com/ARNAV2684/Flickstat/pull/234)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-10T23:04:42+05:30.
- **Recovered commit:** [`707366443528`](https://github.com/ARNAV2684/Flickstat/commit/7073664435286b750fe0551b54a2d9948cc27077).
- **Changed-path footprint:** 34 paths; frontend: 34.
- **Recovered non-merge change subjects:**
  - added instructions in claude.md to work on the league switch later + frontend.md
  - wiring to the layout file
  - league switch loader screen component
  - loader json,gif + required packages
  - fixed the react state before component render bug
  - league accent component below the nav bar
  - maintaining a league registary in hub chrome component + loading state polished in the dropdown
  - Mobile view wiring of league pill and removal of filters from components
  - Hide the league switch pill when the pwa insatll banner is active
  - mobile league pill component + import
  - docking logic on the league switch to retain scroll position
  - importing the component on the nav bar
  - new league chip nav bar component
  - import the hub components in the home content
  - Global league switcher below the nav bar + inrdoducing smooth league switch with a progress bar
  - Removal of filters from all home page components
  - League scope to hub router making a root state + fixing the league switch bug

#### [PR #235 — Vedant/player profile changes](https://github.com/ARNAV2684/Flickstat/pull/235)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-10T23:05:46+05:30.
- **Recovered commit:** [`ec4787bdea39`](https://github.com/ARNAV2684/Flickstat/commit/ec4787bdea395eecedf7daf3c46ce734a5f2d194).
- **Changed-path footprint:** 16 paths; frontend: 16.
- **Recovered non-merge change subjects:**
  - pass working redesign team page
  - Shot map redesign + details component
  - Minor UI fixes
  - goal icons + minor UI changes in the key events component
  - new components + minor UI fixes
  - reciever added in pass map componenet

#### [PR #236 — Team page: rebuild the analytics, and fix the data three of the cards were drawing](https://github.com/ARNAV2684/Flickstat/pull/236)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-10T23:13:55+05:30.
- **Recovered commit:** [`2dc4fffdb1ce`](https://github.com/ARNAV2684/Flickstat/commit/2dc4fffdb1cec9482f4f174c33abbd0b7bb33b86).
- **Changed-path footprint:** 29 paths; frontend: 21, supabase: 8.
- **Recovered non-merge change subjects:**
  - Analytics on a desktop: one column, each card splitting its own width
  - Foul DNA: fouls committed, not fouls counted twice
  - Pressing: add PPDA for clubs, and plot it against press height
  - Chance creation: where the chances come from, and what became of them
  - Goal timing: every goal on a timeline, not seven totals
  - Fix six La Liga clubs being counted twice in every match statistic
  - Pressing zones, and two fixes to the season trajectory
  - Season trajectory: rebuild it as the title race
  - Trajectory backend: the title race, and a position bug it was drawing
  - Standings tab: build the redesign, with real European places
  - Fixtures tab: build the redesign, with one query behind it
  - Team header: make it actually work on a phone
  - Team header: give the numbers a peer group, like the player header

#### [PR #237 — Vedant/new greys](https://github.com/ARNAV2684/Flickstat/pull/237)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-17T23:30:34+05:30.
- **Recovered commit:** [`fb73cb8bec5a`](https://github.com/ARNAV2684/Flickstat/commit/fb73cb8bec5ada7ef9875631423acd1364cdb059).
- **Changed-path footprint:** 111 paths; frontend: 111.
- **Recovered non-merge change subjects:**
  - refactor PassMapDesktop selection card styles with new Tailwind classes
  - replacing hex codes with orange tailwind css classes
  - Orange tailwind css classes + instructions in agents.md
  - Replacing the major grey classes with new tailwind classes
  - new tailwind classes + agents.md instruction
  - scroll fade leak fixed in all components
  - pass map shadow fixed
  - filter fixes on player profile page
  - agent instructions for uniformity in UI

#### [PR #238 — Take the Supabase key out of the browser, and make scraping expensive](https://github.com/ARNAV2684/Flickstat/pull/238)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-18T17:48:26+05:30.
- **Recovered commit:** [`242daaf4d5fd`](https://github.com/ARNAV2684/Flickstat/commit/242daaf4d5fddc79dd3ae047302048c92cb7c6bf).
- **Changed-path footprint:** 34 paths; docs: 1, frontend: 32, supabase: 1.
- **Recovered non-merge change subjects:**
  - Take the Supabase key out of the browser, and make scraping expensive

#### [PR #239 — Vedant/UI fixes player profile](https://github.com/ARNAV2684/Flickstat/pull/239)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-18T23:10:27+05:30.
- **Recovered commit:** [`d85264d34845`](https://github.com/ARNAV2684/Flickstat/commit/d85264d348459f4f82f41dd66d70f4ac1307599f).
- **Changed-path footprint:** 10 paths; frontend: 9, supabase: 1.
- **Recovered non-merge change subjects:**
  - refactor: enhance mobile performance display with new TopperMost components and responsive layout
  - refactor PlayerHeader component for improved layout and responsive text sizing
  - refactor gameweek leader functions to cover a single gameweek instead of eight days
  - refactor PassMapMobile component for improved interaction and layout
  - Skeleton state changes+ header component changes

#### [PR #240 — Pipeline: retry Understat page loads, and make the resume lookup a 1 ms read](https://github.com/ARNAV2684/Flickstat/pull/240)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-19T14:36:22+05:30.
- **Recovered commit:** [`8066a3ebce82`](https://github.com/ARNAV2684/Flickstat/commit/8066a3ebce829a103ae4123cc13b6ac5d1c0953e).
- **Changed-path footprint:** 6 paths; backend: 5, supabase: 1.
- **Recovered non-merge change subjects:**
  - Pipeline: retry Understat page loads, and make the resume lookup a 1 ms read

#### [PR #241 — Match timeline: stop inventing own goals](https://github.com/ARNAV2684/Flickstat/pull/241)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-20T20:24:05+05:30.
- **Recovered commit:** [`45704d9f5817`](https://github.com/ARNAV2684/Flickstat/commit/45704d9f5817a83b292347fd38930cb9ed27aee3).
- **Changed-path footprint:** 1 paths; supabase: 1.
- **Recovered non-merge change subjects:**
  - Match timeline: stop inventing own goals

#### [PR #242 — Refactor FixturesSection to join on lens_team_id for accurate team fo…](https://github.com/ARNAV2684/Flickstat/pull/242)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-20T20:24:24+05:30.
- **Recovered commit:** [`9dd0707adcb9`](https://github.com/ARNAV2684/Flickstat/commit/9dd0707adcb946421f5ecbb886e831d76619202a).
- **Changed-path footprint:** 3 paths; frontend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Refactor FixturesSection to join on lens_team_id for accurate team form retrieval

#### [PR #243 — Match pages: name players we have not linked yet, and label staff bookings](https://github.com/ARNAV2684/Flickstat/pull/243)

- **Status:** Merged.
- **Merge timestamp:** 2026-10-20T20:45:12+05:30.
- **Recovered commit:** [`ff3d71963135`](https://github.com/ARNAV2684/Flickstat/commit/ff3d7196313591abadcf00bb0b74fef28c31fdf9).
- **Changed-path footprint:** 3 paths; supabase: 3.
- **Recovered non-merge change subjects:**
  - Match pages: name players we have not linked yet, and label staff bookings

#### [PR #244 — Vedant/scraping prevention](https://github.com/ARNAV2684/Flickstat/pull/244)

- **Status:** Merged.
- **Merge timestamp:** 2026-11-08T12:09:31+05:30.
- **Recovered commit:** [`6159e65b1d82`](https://github.com/ARNAV2684/Flickstat/commit/6159e65b1d82435cf172bf9fe2f3489a17d817b5).
- **Changed-path footprint:** 42 paths; backend: 4, docs: 1, frontend: 28, login-art-preview: 5, supabase: 4.
- **Recovered non-merge change subjects:**
  - feat: enhance squad display with dossier suggestions and deadline strip components
  - feat: add gameweek prop to FplChipRail component for enhanced squad display
  - feat: add PWA installation tracking to profiles table
  - feat: add SQL migration to revoke select access on manager dataset tables
  - feat: add FplLiveFigure component for animated live score display
  - Add FPL squad signals and enhance team query with next deadline and previous overall rank
  - Add season start year handling to FPL scrapers for accurate data processing
  - Add FPL season key and manager-gameweek dataset migrations
  - Add Slide 5: Implement shot map to goal frame animation with detailed statistics
  - Enhance login prompt styling and add floodlight effect to form panel
  - Implement login prompt for anonymous users with state management and SVG artwork
  - Add botid dependency to enhance bot verification capabilities
  - Enhance bot verification logic by refining DNS handling and error responses
  - Refactor bot verification logic to enhance crawler detection and response handling
  - Refactor SiteTicker to remove leagues ticker and simplify props
  - Add header checks and crawler verification to enhance bot protection
  - Implement bot verification and enhance request security in proxy and vercel configurations
  - Add guidelines for database access during Supabase MCP downtime
  - add FPL manager-gameweek dataset design document

#### [PR #245 — Scrapers: pin the runner image, and give service_role a longer timeout](https://github.com/ARNAV2684/Flickstat/pull/245)

- **Status:** Merged.
- **Merge timestamp:** 2026-11-08T12:09:55+05:30.
- **Recovered commit:** [`2aeca73c6794`](https://github.com/ARNAV2684/Flickstat/commit/2aeca73c67948dd832c51ab3e027469747d43c22).
- **Changed-path footprint:** 4 paths; .github: 1, backend: 2, supabase: 1.
- **Recovered non-merge change subjects:**
  - Pipeline: an Understat outage no longer holds back the results
  - Scrapers: pin the runner image, and give service_role a longer timeout

### PRs #246–#258

*Updated through #258.* #251 is an unused number. Details are in Part VI.

#### [PR #246 — Vedant/fpl data modelling](https://github.com/ARNAV2684/Flickstat/pull/246)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-08T06:39:33Z.
- **Recovered commit:** [`517ac2946dcc`](https://github.com/ARNAV2684/Flickstat/commit/517ac2946dcc3ee51f485d7f8b7c6c9b63cbdeaf).
- **Changed-path footprint (merge vs first parent):** 4 paths; frontend: 4.
- **Summary:** FPL season key (0150), manager-gameweek dataset (0151–0152), `profiles.pwa_installed` (0153), fantasy team polish. Merged before #245; its code was already in the #245 tree via the #244 branch.
- **Recovered non-merge change subjects:**
  - feat: enhance squad display with dossier suggestions and deadline strip components
  - feat: add gameweek prop to FplChipRail component for enhanced squad display

#### [PR #247 — Upgrade Next.js 16.4.0 → 16.4.6 (security advisory)](https://github.com/ARNAV2684/Flickstat/pull/247)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-11T09:29:29Z.
- **Recovered commit:** [`7b830ca50a02`](https://github.com/ARNAV2684/Flickstat/commit/7b830ca50a02079f7a4ae5d8691262cf98533622).
- **Changed-path footprint (merge vs first parent):** 3 paths; frontend: 3.
- **Summary:** `next` ^16.4.6 and `experimental.agentUpgrade: "security"`. Production deploy canceled.
- **Recovered non-merge change subjects:**
  - Upgrade Next.js 16.4.0 -> 16.4.6 for a security advisory

#### [PR #248 — Vedant/fpl optimizations](https://github.com/ARNAV2684/Flickstat/pull/248)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-16T12:55:45Z.
- **Recovered commit:** [`38996418a45d`](https://github.com/ARNAV2684/Flickstat/commit/38996418a45daa0e3186279d14cd1dd617b50cad).
- **Changed-path footprint (merge vs first parent):** 60 paths; docs: 3, frontend: 56, supabase: 1.
- **Summary:** `/api/fantasy/player-replace`: bands served whole, sorted and revealed in memory. 0154 "Suggested in" inputs, `/fantasy/fpl-team-id` guide, replacement workspace. Production deploy canceled.
- **Recovered non-merge change subjects:**
  - feat: enhance workspace table by removing lens functionality and restoring full column display
  - feat: streamline replacement workspace by removing lens functionality and enhancing table display
  - feat: remove lens functionality from workspace
  - Add clickable mock of the proposed Fantasy team page
  - feat: add comprehensive UI and UX documentation for Fantasy Premier League integration
  - feat: update layout and page components for improved player rail and mobile comparison integration
  - feat: replace SuggestedIn component with SuggestedInBox for improved UI integration
  - feat: implement mobile comparison panel and enhance player dossier with suggested replacements
  - feat: integrate affordable results in suggested-in box and optimize workspace compare functionality
  - feat: enhance FplReplacementWorkspace with variant prop and improve UI elements in workspace toolbar
  - feat: add gameweek parsing utility and implement useCompareWalk for candidate navigation
  - feat: remove obsolete replacement components for codebase optimization
  - feat: enhance fantasy replacements section with new columns and workspace features
  - feat: implement workspace components for player replacement and squad management
  - feat: add lenses and stretch band functionality for enhanced player analysis and budget management
  - feat: enhance player comparison functionality with hover previews and selection context updates
  - feat: add FplH2hCard component for player comparison and enhance FplGameweekSwitcher with improved escape key handling
  - feat: add FplDeadlineCard, FplTermTip, FplPlayerRail, and FplAffordableCache components for enhanced player management and information display
  - feat: implement suggested player grouping and ordering in replacement components
  - feat: enhance fantasy team page with new components and layout adjustments
  - feat: add gw_points and defcon fields to FplCandidate interface and related functions
  - feat: add get_fpl_replacement_candidates function with new input metrics and ranking logic
  - feat: add FPL team ID guide page and update references in existing components
  - feat: update brand kit with official cream colour and clarify graphite value
  - feat: add comprehensive brand and colour kit documentation
  - …and 5 more

#### [PR #249 — Shots: BSD fills in when Understat does not deliver, and every reader agrees](https://github.com/ARNAV2684/Flickstat/pull/249)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:39:45Z.
- **Recovered commit:** [`9565c811791f`](https://github.com/ARNAV2684/Flickstat/commit/9565c811791fbad903d6e2e0b8f4df37b8d48bba).
- **Changed-path footprint (merge vs first parent):** 1 paths; supabase: 1.
- **Summary:** BSD fallback (0155–0157) and own goals not shots (0158). Content landed first through #253; this merge commit adds only 0158.
- **Recovered non-merge change subjects:**
  - Shots: an own goal is not a shot, anywhere shots are counted

#### [PR #250 — Season totals: rebuild 2026/27 from our own data, so they stop freezing with Understat](https://github.com/ARNAV2684/Flickstat/pull/250)

- **Status:** Closed without merge (2026-11-22T01:47:51Z), based on `azeem/bsd-shots-fallback`.
- **Summary:** `mv_player_season_totals` (0159), Understat shot de-dupe (0160), floors refresh totals first (0161). **Not shipped through this PR**, but its commits reached `main` through #253, so the work is present.

#### PR #251 — number not used

- **Status:** No pull request or issue exists with this number.

#### [PR #252 — Vedant/fpl optimizations](https://github.com/ARNAV2684/Flickstat/pull/252)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:39:45Z.
- **Recovered commit:** [`671f8103b9ae`](https://github.com/ARNAV2684/Flickstat/commit/671f8103b9ae893998515a80c2570ba19dc5f27d).
- **Changed-path footprint (merge vs first parent):** 31 paths; .github: 1, backend: 9, docs: 1, frontend: 13, supabase: 7.
- **Summary:** FPL team page pitch, rail and dossier-sheet revamp, plus the BSD fallback plan and migrations. Content was already on `main` via #253.
- **Recovered non-merge change subjects:**
  - Season totals: rebuild 2026/27 from our own data, so they stop freezing with Understat
  - Shots: an own goal is not a shot, anywhere shots are counted
  - Docs: record what the BSD shots fallback became, and how to run it
  - Shots: read every shot through club_shots, so BSD shots reach the site
  - Shots: fetch from BSD when Understat does not deliver them
  - doubling the rollback
  - ORDER BY fixes to the migration
  - BSD shots data as fallback migrations
  - Bsd shot fallback dump files and checks
  - Add implementation plan for BSD shots fallback when Understat is down

#### [PR #253 — Vedant/loader fixes](https://github.com/ARNAV2684/Flickstat/pull/253)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:39:43Z.
- **Recovered commit:** [`fc4922931a3b`](https://github.com/ARNAV2684/Flickstat/commit/fc4922931a3be1c4b0ee22e368d205ada5f8c7b1).
- **Changed-path footprint (merge vs first parent):** 74 paths; .github: 1, backend: 10, docs: 4, frontend: 51, supabase: 8.
- **Summary:** Match Stats tab (pass network, player scatter), goalkeeper Save Map (0162 → 0168), hub skeleton, single recent-search load, FPL polish. Also carried #249 and #250's commits to `main`.
- **Recovered non-merge change subjects:**
  - feat: add player photo support to PlayerScatter component and update player stats fetching
  - feat: add custom hook useElementWidth to track element's width using ResizeObserver
  - Add home and away scores to WcMatchAnalysis component for improved match details
  - refactor: improve recent cache handling and loading logic in search modal
  - refactor: streamline recent searches loading and caching mechanism
  - feat: implement recent searches functionality with caching and improved loading logic
  - fix: update interaction instructions for key stats display
  - feat: integrate goalkeeper shots faced functionality and update save map component
  - feat: add goalkeeper save map components for desktop and mobile views
  - feat: add ShotFaced type and implement goalkeeper shots faced functionality in player queries
  - feat: add get_goalkeeper_shots_faced function to retrieve on-target shots faced by goalkeepers
  - feat: implement HubSkeleton component for loading state in competition hub
  - Enhance FPL dossier suggestions and player rail with new avatar component and reason badges for improved visual clarity
  - Refactor FplSquadBench component by commenting out unused ordinal logic and updating QuestionGlyph dimensions for improved styling
  - Refactor FPL term tip and overlay panel styles for improved consistency
  - Enhance FPL player rail with new GhostCards component and update empty state messaging
  - Update aspect ratio calculations in FPL pitch layout for improved responsiveness
  - Update FPL pitch and player card layout for new band design and dimensions
  - Season totals: rebuild 2026/27 from our own data, so they stop freezing with Understat
  - Shots: an own goal is not a shot, anywhere shots are counted
  - Docs: record what the BSD shots fallback became, and how to run it
  - Shots: read every shot through club_shots, so BSD shots reach the site
  - Shots: fetch from BSD when Understat does not deliver them
  - doubling the rollback
  - ORDER BY fixes to the migration
  - …and 8 more

#### [PR #254 — Match page revamp: header, key events, lineups, xG, attack routes, zone dominance + home scatter](https://github.com/ARNAV2684/Flickstat/pull/254)

- **Status:** Merged into `azeem/season-totals-from-our-data`.
- **Merge timestamp:** 2026-11-22T01:41:23Z.
- **Recovered commit:** [`588dbe64a015`](https://github.com/ARNAV2684/Flickstat/commit/588dbe64a0151ae37ffa20e499022384be8e18a0).
- **Changed-path footprint (merge vs first parent):** 26 paths; backend: 3, frontend: 17, supabase: 6.
- **Summary:** Migrations 0162–0167. Merged into #250's branch, not `main`; landed on `main` by #256.
- **Recovered non-merge change subjects:**
  - Home page: the redesigned Season Player Comparison
  - Zone Dominance v2: nine zones, no keepers, time filters, ball winning
  - Match page: Zone Dominance, and room for the share button
  - How They Attacked: a standard info icon in place of the hand-drawn i
  - How They Attacked: an info button that explains the card
  - Match page: How They Attacked, on the corrected flank method
  - Expected Goals: smaller headline numbers and a shorter share label on phones
  - Match page: the redesigned Expected Goals card
  - Match page: the redesigned Lineups card
  - Match page: the redesigned Key Events card
  - Match header: fit the top bar on phones, drop the share button
  - Match page: the redesigned header

#### [PR #255 — Security: clear the dependency advisories that stop next build](https://github.com/ARNAV2684/Flickstat/pull/255)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:18:46Z.
- **Recovered commit:** [`ce4427fd7b0a`](https://github.com/ARNAV2684/Flickstat/commit/ce4427fd7b0a29b741cb219da0a889c4a6bc0498).
- **Changed-path footprint (merge vs first parent):** 2 paths; frontend: 2.
- **Summary:** `npm audit fix` and removal of `@vercel/og`: 22 findings (7 high) → 4 moderate dev-only. Production deploy canceled.
- **Recovered non-merge change subjects:**
  - Security: clear the dependency advisories that stop next build

#### [PR #256 — Land #254 (match page revamp) on main](https://github.com/ARNAV2684/Flickstat/pull/256)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:47:18Z.
- **Recovered commit:** [`31c780025e87`](https://github.com/ARNAV2684/Flickstat/commit/31c780025e87213b6c7486d4cd878a26b05106da).
- **Changed-path footprint (merge vs first parent):** 26 paths; backend: 3, frontend: 17, supabase: 6.
- **Summary:** Takes #254's branch head to `main`: exactly #254's 26 files.
- **Recovered non-merge change subjects:**
  - Home page: the redesigned Season Player Comparison
  - Zone Dominance v2: nine zones, no keepers, time filters, ball winning
  - Match page: Zone Dominance, and room for the share button
  - How They Attacked: a standard info icon in place of the hand-drawn i
  - How They Attacked: an info button that explains the card
  - Match page: How They Attacked, on the corrected flank method
  - Expected Goals: smaller headline numbers and a shorter share label on phones
  - Match page: the redesigned Expected Goals card
  - Match page: the redesigned Lineups card
  - Match page: the redesigned Key Events card
  - Match header: fit the top bar on phones, drop the share button
  - Match page: the redesigned header

#### [PR #257 — Renumber goalkeeper migration 0162 → 0168 (duplicate number)](https://github.com/ARNAV2684/Flickstat/pull/257)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:50:42Z.
- **Recovered commit:** [`ddc193948cf8`](https://github.com/ARNAV2684/Flickstat/commit/ddc193948cf8bbe1bcb912e50cf687e14a9c32a5).
- **Changed-path footprint (merge vs first parent):** 1 paths; supabase: 1.
- **Summary:** Rename only; no database impact.
- **Recovered non-merge change subjects:**
  - Renumber get_goalkeeper_shots_faced migration 0162 -> 0168

#### [PR #258 — docs: add complete project report through PR #245](https://github.com/ARNAV2684/Flickstat/pull/258)

- **Status:** Merged into `main`.
- **Merge timestamp:** 2026-11-22T01:57:18Z.
- **Recovered commit:** [`b7efd5f48084`](https://github.com/ARNAV2684/Flickstat/commit/b7efd5f48084d85b7e8cb693d24c352dd789103e).
- **Changed-path footprint (merge vs first parent):** 1 paths; docs: 1.
- **Summary:** Adds this report (as `PROJECT_REPORT_THROUGH_PR245.md`).
- **Recovered non-merge change subjects:**
  - docs: add complete project report through PR #245

## Appendix C — App route and endpoint catalog

This catalog establishes source presence. It is not an independently exercised URL availability test. `page.tsx` files include grouped auth/dev/private paths, not only public pages.

| Source route | Classification / availability caveat |
|---|---|
| [`/login`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/%28auth%29/login/page.tsx) | Product/utility page or route; source-confirmed |
| [`/welcome`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/%28auth%29/welcome/page.tsx) | Product/utility page or route; source-confirmed |
| [`/about`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/about/page.tsx) | Product/utility page or route; source-confirmed |
| [`/account`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/account/page.tsx) | Account surface; page-level auth gate |
| [`/admin/results`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/admin/results/page.tsx) | Administrative surface; action checks required |
| [`/api/matches`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/matches/route.ts) | Bounded/cacheable server data API |
| [`/api/og/compare/[slugA]/[slugB]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/og/compare/%5BslugA%5D/%5BslugB%5D/route.tsx) | Server-rendered social preview image |
| [`/api/og/match/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/og/match/%5Bslug%5D/route.tsx) | Server-rendered social preview image |
| [`/api/og/player/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/og/player/%5Bslug%5D/route.tsx) | Server-rendered social preview image |
| [`/api/og/team/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/og/team/%5Bslug%5D/route.tsx) | Server-rendered social preview image |
| [`/api/revalidate`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/revalidate/route.ts) | Secret-authenticated revalidation POST |
| [`/api/search`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/search/route.ts) | Bounded/cacheable server data API |
| [`/api/wc/lineup`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/wc/lineup/route.ts) | Retained bounded WC JSON API; separate from WC page gate |
| [`/api/wc/live`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/api/wc/live/route.ts) | Retained bounded WC JSON API; separate from WC page gate |
| [`/auth/callback`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/auth/callback/route.ts) | Authentication callback endpoint |
| [`/auth/confirm`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/auth/confirm/route.ts) | Authentication callback endpoint |
| [`/compare/[slugA]/[slugB]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/compare/%5BslugA%5D/%5BslugB%5D/page.tsx) | Product/utility page or route; source-confirmed |
| [`/dev/overlay-harness`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/dev/overlay-harness/page.tsx) | Development harness; not a product claim |
| [`/fantasy/connect`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/fantasy/connect/page.tsx) | Session-gated personalized feature |
| [`/fantasy`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/fantasy/page.tsx) | Product/utility page or route; source-confirmed |
| [`/fantasy/team`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/fantasy/team/page.tsx) | Session-gated personalized feature |
| [`/fpl`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/fpl/page.tsx) | Product/utility page or route; source-confirmed |
| [`/leagues/[competition]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/leagues/%5Bcompetition%5D/page.tsx) | Product/utility page or route; source-confirmed |
| [`/leagues`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/leagues/page.tsx) | Product/utility page or route; source-confirmed |
| [`/match/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/match/%5Bslug%5D/page.tsx) | Product/utility page or route; source-confirmed |
| [`/matches`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/matches/page.tsx) | Product/utility page or route; source-confirmed |
| [`/`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/page.tsx) | Product/utility page or route; source-confirmed |
| [`/player/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/player/%5Bslug%5D/page.tsx) | Product/utility page or route; source-confirmed |
| [`/privacy`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/privacy/page.tsx) | Product/utility page or route; source-confirmed |
| [`/search`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/search/page.tsx) | Product/utility page or route; source-confirmed |
| [`/stats-export`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/stats-export/route.ts) | Honeypot logger; returns 404/noindex; firewall block requires external rule |
| [`/team/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/team/%5Bslug%5D/page.tsx) | Product/utility page or route; source-confirmed |
| [`/ucl/[season]/match/[event_id]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/ucl/%5Bseason%5D/match/%5Bevent_id%5D/page.tsx) | Retained UCL semifinal/final archive implementation |
| [`/ucl/[season]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/ucl/%5Bseason%5D/page.tsx) | Retained UCL semifinal/final archive implementation |
| [`/worldcup/bracket`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/bracket/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/compare/[slugA]/[slugB]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/compare/%5BslugA%5D/%5BslugB%5D/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/group/[id]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/group/%5Bid%5D/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/leaderboard`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/leaderboard/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/match/[match_no]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/match/%5Bmatch_no%5D/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/match/[match_no]/predict`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/match/%5Bmatch_no%5D/predict/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/player/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/player/%5Bslug%5D/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/stats`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/stats/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/team/[slug]`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/team/%5Bslug%5D/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |
| [`/worldcup/teams`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/app/worldcup/teams/page.tsx) | Historical World Cup page; rewritten to 404 by proxy |

## Appendix D — Frontend query-module and RPC inventory

Exports and literal RPC names were extracted from source. Dynamic/helper-mediated calls may not appear in the literal list; this is not a live database function catalog.

### [`frontend/lib/queries/compare.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/compare.ts)

- **Exported functions:** `getCompareCandidates`, `getCompareCandidatePool`
- **Literal RPC calls:** `get_compare_candidates`

### [`frontend/lib/queries/competitions.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/competitions.ts)

- **Exported functions:** `getCompetitions`, `getLiveCompetitions`, `getCompetitionBySlug`
- **Literal RPC calls:** `get_competitions`

### [`frontend/lib/queries/fantasy-showcase.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/fantasy-showcase.ts)

- **Exported functions:** `getFantasyShowcase`
- **Literal RPC calls:** `get_fpl_current_event`

### [`frontend/lib/queries/fpl-compare.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/fpl-compare.ts)

- **Exported functions:** `getFplComparePair`
- **Literal RPC calls:** `get_fpl_current_event`, `get_fpl_elements_by_lens_ids`, `get_fpl_player_gw_history`, `get_fpl_team_bridge`

### [`frontend/lib/queries/fpl-profile.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/fpl-profile.ts)

- **Exported functions:** `getFplPlayerProfile`
- **Literal RPC calls:** `get_fpl_current_event`, `get_fpl_elements_by_lens_ids`, `get_fpl_player_defcon`, `get_fpl_player_gw_history`, `get_fpl_player_past_seasons`

### [`frontend/lib/queries/fpl-team.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/fpl-team.ts)

- **Exported functions:** `getFplSquad`, `findFplSquadPlayer`, `getFplReplacements`, `getFplReplacementBand`, `getFplPlayerDossier`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/fpl.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/fpl.ts)

- **Exported functions:** `getFplPlayerPool`, `getFplInjuryList`, `getFplPriceChanges`, `getFplFixtureTicker`, `getFplSetPieceTakers`, `getFplPlayersByElementIds`, `getFplReplacementCandidates`, `getFplChips`
- **Literal RPC calls:** `get_fpl_chips`, `get_fpl_fixture_ticker`, `get_fpl_injury_list`, `get_fpl_player_pool`, `get_fpl_players_by_element_ids`, `get_fpl_price_changes`, `get_fpl_replacement_candidates`, `get_fpl_set_piece_takers`

### [`frontend/lib/queries/grades.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/grades.ts)

- **Exported functions:** `getGradedPlayers`, `getGradeLeadersByRole`, `getGradeTiers`, `getPlayerRoleGrade`
- **Literal RPC calls:** `get_player_role_grade`, `get_player_role_percentile_pool`

### [`frontend/lib/queries/landing.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/landing.ts)

- **Exported functions:** `getMatchesByMonth`, `getTopScorers`, `getShotsForPlayers`, `getRecentMatches`, `getTopCreators`, `getAllTeams`, `getUpcomingFixtures`, `getRecentResults`, `getMatchXgTotals`, `getTopDribblers`, `getTopDefensiveWorkhorses`, `getSeasonScatter`, `getFeaturedMatchSlug`, `getGameweekTopShooter`, `getGameweekTopCreator`, `getGameweekTopDribbler`, `getGameweekTopGoalkeeper`, `getGameweekTopDefender`
- **Literal RPC calls:** `get_gameweek_top_creator`, `get_gameweek_top_defender`, `get_gameweek_top_dribbler`, `get_gameweek_top_goalkeeper`, `get_gameweek_top_shooter`, `get_matches_by_month`, `get_recent_results`, `get_season_player_scatter`, `get_top_creators`, `get_top_defensive_workhorses`, `get_top_dribblers`, `get_top_scorers`, `get_upcoming_fixtures`

### [`frontend/lib/queries/match.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/match.ts)

- **Exported functions:** `getMatchBySlug`, `getAllMatchSlugs`, `getMatchKeyEvents`, `getMatchMomentumEvents`, `getMatchFlankStats`, `getMatchTeamStats`, `getMatchHeatmap`, `getMatchPassNetwork`, `getMatchPlayerStats`, `getMatchShots`
- **Literal RPC calls:** `get_all_match_slugs`, `get_match_by_slug`, `get_match_flank_stats`, `get_match_heatmap`, `get_match_key_events`, `get_match_momentum_events`, `get_match_pass_network`, `get_match_player_stats`, `get_match_team_stats`

### [`frontend/lib/queries/media.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/media.ts)

- **Exported functions:** `getTrendingForTeam`, `getMatchHighlight`, `getTrendingRail`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/percentiles.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/percentiles.ts)

- **Exported functions:** `getPercentileFloor`
- **Literal RPC calls:** `get_percentile_floor`

### [`frontend/lib/queries/player.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/player.ts)

- **Exported functions:** `getPlayerSeasons`, `getAllPlayerSlugs`, `getPlayerBySlug`, `getPlayerSeasonStats`, `getPlayerShots`, `getPlayerEventStats`, `getPlayerHeatmap`, `getPlayerTouchEvents`, `getPlayerPasses`, `getPlayerDefensiveActions`, `getGoalkeeperEvents`, `getPlayerRadar`, `getPlayerHeatmapFiltered`, `getPlayerLongBallStats`, `getGoalkeeperMatchStats`, `getPlayerAppearanceStats`, `getTeamsForBadges`, `resolvePlayerScope`
- **Literal RPC calls:** `get_all_player_slugs`, `get_goalkeeper_events`, `get_goalkeeper_match_stats`, `get_player_appearance_stats`, `get_player_by_slug`, `get_player_defensive_actions`, `get_player_event_stats`, `get_player_heatmap`, `get_player_heatmap_filtered`, `get_player_long_ball_stats`, `get_player_passes`, `get_player_radar`, `get_player_season_stats`, `get_player_seasons`, `get_player_shots`, `get_player_touch_events`, `get_team_badges`

### [`frontend/lib/queries/predictions.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/predictions.ts)

- **Exported functions:** `getMatchWindow`, `getMyEntry`, `getMatchLineups`, `getMatchActuals`, `getNationMatchColours`, `getProfileStats`, `getLeaderboard`, `getAvailableRounds`, `getScoredMatches`, `getMyPredictions`
- **Literal RPC calls:** `get_wc_predict_lineup`, `pg_available_rounds`, `pg_leaderboard_scoped`, `pg_profile_stats`, `pg_scored_matches`

### [`frontend/lib/queries/safe-cache.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/safe-cache.ts)

- **Exported functions:** `getThing`, `getThing`, `safeFallback`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/search-suggestions.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/search-suggestions.ts)

- **Exported functions:** `getSearchSuggestions`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/search.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/search.ts)

- **Exported functions:** `searchPlayers`, `searchTeams`
- **Literal RPC calls:** `search_players`, `search_teams`

### [`frontend/lib/queries/team.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/team.ts)

- **Exported functions:** `getTeamSeasons`, `resolveTeamScope`, `getAllTeamSlugs`, `getTeamBySlug`, `getTeamSquad`, `getTeamFormation`, `getTeamFixtureDetails`, `getTeamMatches`, `getLeagueStandings`, `getTeamFormTable`, `getTeamXgTable`, `getLeagueRace`, `getTeamPressingZones`, `getTeamGoalTimeline`, `getTeamChanceCreation`, `getLeaguePressingBoard`, `getLeagueFoulBoard`, `getTeamPositionHistory`, `getTeamAnalytics`
- **Literal RPC calls:** `get_all_team_slugs`, `get_league_foul_board`, `get_league_position_history`, `get_league_pressing_board`, `get_league_standings`, `get_team_analytics`, `get_team_by_slug`, `get_team_chance_creation`, `get_team_fixture_details`, `get_team_form_table`, `get_team_goal_timeline`, `get_team_latest_formation`, `get_team_matches`, `get_team_position_history`, `get_team_pressing_zones`, `get_team_seasons`, `get_team_squad`, `get_team_xg_table`

### [`frontend/lib/queries/ucl.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/ucl.ts)

- **Exported functions:** `getUclFixtures`, `getUclMatch`, `getAllUclEventIds`
- **Literal RPC calls:** `get_ucl_fixtures`, `get_ucl_match`

### [`frontend/lib/queries/wc/compare-input.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/compare-input.ts)

- **Exported functions:** `wcCompareProfile`, `wcCompareInput`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/compare.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/compare.ts)

- **Exported functions:** `getWcCompareCandidates`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/grades.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/grades.ts)

- **Exported functions:** `getWcPlayerGrades`, `getWcGradeLeaders`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/groups.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/groups.ts)

- **Exported functions:** `getWcGroupsWithStandings`, `getWcGroupDetail`, `getWcGroupTopLineup`
- **Literal RPC calls:** `get_wc_group_top_lineup`

### [`frontend/lib/queries/wc/landing.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/landing.ts)

- **Exported functions:** `getWcUpcomingFixtures`, `getWcTopScorers`, `getWcLegends`, `getWcMatchdayHeroes`, `getWcFeaturedMatch`, `getWcChampion`
- **Literal RPC calls:** `get_wc_matchday_heroes`, `get_wc_top_scorers`, `get_wc_upcoming_fixtures`

### [`frontend/lib/queries/wc/match-analysis.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/match-analysis.ts)

- **Exported functions:** `getWcMatchTeamStats`, `getWcMatchHighlights`, `getWcMatchShots`, `getWcMatchOutcome`, `getWcMatchKeyEvents`, `getWcMatchMomentumEvents`, `getWcMatchHeatmap`, `getWcMatchPassNetwork`, `getWcMatchLineups`, `getWcMatchFlankStats`, `getWcMatchPlayerStats`
- **Literal RPC calls:** `get_wc_match_flank_stats`, `get_wc_match_heatmap`, `get_wc_match_key_events`, `get_wc_match_momentum_events`, `get_wc_match_pass_network`, `get_wc_match_player_stats`, `wc_player_slug_map`

### [`frontend/lib/queries/wc/matches.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/matches.ts)

- **Exported functions:** `getWcBracketPreview`, `getWcBracket`, `getWcMatch`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/media.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/media.ts)

- **Exported functions:** `getWcMatchVideos`, `getWcTeamMedia`, `getWcTrendingRail`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/player-analysis.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/player-analysis.ts)

- **Exported functions:** `getWcPlayerRadar`, `getWcPlayerShots`, `getWcPlayerPasses`, `getWcPlayerTouchEvents`, `getWcPlayerDefensiveActions`, `getWcGoalkeeperEvents`, `getWcPlayerEventStats`, `getWcPlayerDefensiveRecord`, `getWcTeamBadges`, `getWcPlayerTournamentStats`
- **Literal RPC calls:** `get_wc_player_radar`

### [`frontend/lib/queries/wc/players.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/players.ts)

- **Exported functions:** `getWcPlayerExtras`, `getAllWcPlayerSlugs`, `getWcPlayerSlugMap`, `getWcPlayerProfile`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/prematch.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/prematch.ts)

- **Exported functions:** `getWcPrematchContext`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

### [`frontend/lib/queries/wc/scatter.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/scatter.ts)

- **Exported functions:** `getWcPlayerScatter`
- **Literal RPC calls:** `get_wc_player_scatter`

### [`frontend/lib/queries/wc/search.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/search.ts)

- **Exported functions:** `searchWcPlayers`, `searchWcTeams`, `searchWcMatches`
- **Literal RPC calls:** `search_wc_players`, `search_wc_teams`

### [`frontend/lib/queries/wc/team-analysis.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/team-analysis.ts)

- **Exported functions:** `getWcTeamMatches`, `getWcTeamAnalytics`
- **Literal RPC calls:** `get_wc_team_analytics`

### [`frontend/lib/queries/wc/teams.ts`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/lib/queries/wc/teams.ts)

- **Exported functions:** `getAllWcTeamSlugs`, `getWcTeamProfile`
- **Literal RPC calls:** No literal RPC name extracted; may use direct reads or helpers.

## Appendix E — Complete SQL migration-file ledger

All 168 migration files in the #245 snapshot are included, plus the 15 added through #258 (0154–0168, 183 in total), linked at `b7efd5f`. The description is a shortened source comment or filename, not confirmation of production application. Duplicate numeric prefixes are preserved as distinct filenames. Baseline schema definitions also exist outside this directory.

| Migration | Source description | Declared functions/tables |
|---|---|---|
| [0001_profiles_auth.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0001_profiles_auth.sql) | Sprint A — Auth foundation Creates the profiles table (extends auth.users), auto-create trigger, and RLS. See docs/PREDICTION_GAME_SPEC.md §5.1 and §5.7. 1. profiles: one row per auth user, world-readable, self-writable. 2. Auto-create a profile row whenever a new auth user is created. security definer so it can insert past RLS;… | `public.handle_new_user`, `public.profiles` |
| [0002_prediction_core.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0002_prediction_core.sql) | Sprint B — Prediction game core data model Tables: pg_match_windows, pg_entries, pg_items, pg_actuals Plus RLS, the server-side kickoff lock, the leaderboard view, and seeded windows. See docs/PREDICTION_GAME_SPEC.md §5–§7. 1. Tables Per-match timing config. match_no is the natural key (matches the /worldcup/match/[match_no] rou… | `public.pg_enforce_lock`, `public.pg_set_updated_at`, `public.pg_actuals`, `public.pg_entries`, `public.pg_items`, `public.pg_match_windows` |
| [0003_harden_pg_functions.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0003_harden_pg_functions.sql) | Sprint B hardening — resolve security-advisor lints on the prediction functions. 1. Pin search_path on pg_set_updated_at (lint 0011 function_search_path_mutable). 2. These are trigger-only SECURITY DEFINER functions. They must not be invokable via PostgREST RPC by API roles (lint 0028 anon_security_definer_function_executable). … | `public.pg_set_updated_at` |
| [0004_dimension_flanks.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0004_dimension_flanks.sql) | Sprint C alignment: the "attack by flanks" component (flank-attack.tsx) is the chosen dimension, not "territory"/zone-dominance. Rename the allowed value. | ALTER/repair/view/index/policy work; see SQL |
| [0005_fix_entries_policy_shadowing.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0005_fix_entries_policy_shadowing.sql) | Fix: the entries RLS subqueries used a bare `match_no`, which Postgres binds to the subquery's own table (w.match_no = w.match_no) → matches all 104 windows → scalar subquery returns >1 row → "more than one row returned by a subquery". Qualify as pg_entries.match_no so it refers to the target row. | ALTER/repair/view/index/policy work; see SQL |
| [0006_fix_leaderboard_fanout.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0006_fix_leaderboard_fanout.sql) | Fix: pg_leaderboard joined pg_entries → pg_items, fanning out total_score (summed once per item → N× inflated). Aggregate entry totals and item-level accuracy separately, then join on user_id. | ALTER/repair/view/index/policy work; see SQL |
| [0007_profile_stats.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0007_profile_stats.sql) | Profile / tactical-CV stats for a user, computed from scored predictions. security invoker: runs with the caller's RLS. Scored entries/items + the leaderboard view are world-readable, so global rank / "called it" work. | `public.pg_profile_stats` |
| [0008_wc_raw_bsd_lineups.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0008_wc_raw_bsd_lineups.sql) | WC BSD lineups raw table — mirrors UCL raw_bsd_lineups. Persists BSD lineup rows (which carry BOTH player-id spaces: bsd_player_id + bsd_api_id), so the resolver can bridge shots (bsd_api_id) and player-stats (bsd_player_id) to the same lens_wc_player_id. WC convention: RLS on, anon read. | `public.wc_raw_bsd_lineups` |
| [0009_wc_bsd_shots_natural_key.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0009_wc_bsd_shots_natural_key.sql) | wc_raw_bsd_shots: the unique key included bsd_api_id, which the scraper may learn LATE (older API responses had it as `pid`; current uses `player_id`). A second scrape that fills in bsd_api_id created a DIFFERENT composite key (NULL ≠ number, even with NULLS NOT DISTINCT) → duplicate rows. Replace the key with the natural shot i… | ALTER/repair/view/index/policy work; see SQL |
| [0010_wc_flanks_actual.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0010_wc_flanks_actual.sql) | pg_actuals — flanks dimension transform. Source: wc_raw_whoscored_events_players for a WhoScored match_id_ws. A final-third entry = a successful pass that crosses into the final third (start_x <= 66.66, end_x > 66.66). Bucket end_y to L/C/R (0–33, 33–66, 66–100). Returns the per-team L/C/R % shape that matches the prediction pay… | `public.wc_build_flanks_actual` |
| [0011_wc_formation_actual.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0011_wc_formation_actual.sql) | pg_actuals — formation dimension transform. Source: wc_raw_whoscored_lineups.formation, joined to home/away via wc_raw_whoscored_matches.home_team / away_team. Returns the {home,away} shape that matches the prediction payload (e.g. {"home":"4-3-3","away":"4-2-3-1"}). | `public.wc_build_formation_actual` |
| [0012_wc_pass_links_actual.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0012_wc_pass_links_actual.sql) | pg_actuals — pass_links dimension transform. Source: wc_raw_whoscored_events_players (per-event passer + outcome). Strategy: for each successful Pass, the receiver = the NEXT event of the same team. Pair the passer + receiver, count by unordered pair, take top 3 per team. Resolve player_id_ws to canonical name via the resolver b… | `public.wc_build_pass_links_actual` |
| [0013_wc_webhook_events.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0013_wc_webhook_events.sql) | Durable inbox for BSD webhook deliveries (live odds + key match events). Capture-first design: every delivery lands here RAW, before any parsing. The A2 processor later promotes rows whose bsd_event_id is one of our 104 WC matches into wc_live_snapshots / wc_odds_snapshots — so non-WC deliveries (e.g. a friendly used for testing… | `public.wc_webhook_events` |
| [0014_wc_live_realtime.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0014_wc_live_realtime.sql) | Enable Supabase Realtime on the live tables so the match page's live region gets pushed updates as the relay upserts frames (no polling). Anon SELECT policies already exist; Realtime respects RLS, so anon clients only receive rows they're allowed to read. | ALTER/repair/view/index/policy work; see SQL |
| [0015_wc_raw_bsd_squads.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0015_wc_raw_bsd_squads.sql) | Raw BSD national-team player pools, harvested proactively via /players/?national_team_id=X (BSD doesn't expose /squad/ for nationals, but the players endpoint filtered by national_team_id returns the full pool with dob + nationality). Feeds the BSD resolver pass so every canonical WC player can be bridged to a bsd_player_id BEFO… | `public.wc_raw_bsd_squads` |
| [0016_read_policies_anon_and_authenticated.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0016_read_policies_anon_and_authenticated.sql) | Public content tables were created with SELECT policies scoped to the `anon` role only. A signed-in browser client uses the `authenticated` role, which those policies don't cover, so with RLS enabled every read returned zero rows for logged-in users: the live match region vanished and team colors fell back to defaults (the predi… | ALTER/repair/view/index/policy work; see SQL |
| [0016_wc_homepage_rpcs.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0016_wc_homepage_rpcs.sql) | World Cup 2026 homepage RPCs. Folds the hub's new "living dashboard" reads into proper RPCs (the EPL landing pattern: get_upcoming_fixtures / get_recent_results / get_top_scorers). All are SECURITY INVOKER + STABLE with a pinned search_path (advisor lint 0011) over anon-readable wc_ tables, granted to anon. Pre-tournament data s… | `public.get_wc_matchday_heroes`, `public.get_wc_recent_results`, `public.get_wc_star_players`, `public.get_wc_top_scorers`, `public.get_wc_upcoming_fixtures`, `public.get_wc_young_players` |
| [0017_wc_match_analysis_rpcs.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0017_wc_match_analysis_rpcs.sql) | World Cup 2026 — match-page analysis RPCs (WhoScored event-derived cards). Ports the EPL match RPCs (get_match_pass_network / _heatmap / _momentum_events / _key_events) to the isolated wc_ raw layer so the match page can reuse the same EPL viz components. Server-side aggregation is required because a single match has ~1.3k WhoSc… | `public.get_wc_match_heatmap`, `public.get_wc_match_key_events`, `public.get_wc_match_momentum_events`, `public.get_wc_match_pass_network` |
| [0018_wc_match_analysis_rpcs_round2.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0018_wc_match_analysis_rpcs_round2.sql) | World Cup 2026 — match-page analysis, round 2. Adds the two remaining EPL "Stats tab" cards (flank attack + player scatter) and closes the "Unknown" name gap. Name gap: ~7 players/match feature in WhoScored events+lineups but aren't in wc_player_external_ids (genuine resolver gaps — late call-ups / fringe players with no TM prof… | `public.get_wc_match_flank_stats`, `public.get_wc_match_key_events`, `public.get_wc_match_pass_network`, `public.get_wc_match_player_stats` |
| [0019_wc_odds_detailed_json.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0019_wc_odds_detailed_json.sql) | Detailed per-bookmaker / multi-market odds blob, additive alongside the existing consensus odds_json. Written by the BSD scraper (the rich odds/?event_id= feed); the live relay keeps writing the consensus odds_json. Nullable, so absent = the frontend falls back to the consensus view (no regression). Holds derived consensus + bes… | ALTER/repair/view/index/policy work; see SQL |
| [0020_wc_team_analytics_rpc.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0020_wc_team_analytics_rpc.sql) | World Cup 2026 — nation/team analytics RPC. Ports the team-specific parts of the EPL get_team_analytics onto the wc_ raw layer (WhoScored events aggregated across the nation's tournament matches): chance creation, goal timing, pass network, pressing zones. The EPL press-height / foul-matrix panels are league-wide COMPARISON tabl… | `public.get_wc_team_analytics` |
| [0021_wc_team_analytics_press_foul.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0021_wc_team_analytics_press_foul.sql) | World Cup 2026 — add the league-wide comparison panels to get_wc_team_analytics: press_height (every nation's avg ball-winning height + this nation's rank) and foul_data (every nation's foul count + avg location). These are cross-nation rankings, so they sharpen as more teams play. WhoScored team names map to canonical nations (… | `public.get_wc_team_analytics` |
| [0022_wc_media.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0022_wc_media.sql) | World Cup 2026 — YouTube media tables (mirrors the EPL trending_media flow, isolated wc_ layer). Ingested by the ingest-wc-trending-media edge function from the official FIFA channel; fanned out to match cards / nation Highlights tab / hub rail. RLS: anon+authenticated read on the user-facing tables; ingest log stays closed (ser… | `public.wc_media_channels`, `public.wc_media_ingest_log`, `public.wc_media_teams`, `public.wc_trending_media` |
| [0023_pg_round_leaderboards.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0023_pg_round_leaderboards.sql) | Round + per-match leaderboards for the prediction game. "Round" = every group's matchday N (group stage) or a single knockout stage. Derived live from wc_matches (no stored column → never stale). 1) Each match → its round. Group matchday = kickoff-order within the group, paired (2 games per matchday). Knockouts: one round per st… | `public.pg_available_rounds`, `public.pg_leaderboard_scoped`, `public.pg_scored_matches` |
| [0023_wc_live_events.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0023_wc_live_events.sql) | Live match timeline (goals / cards / subs / VAR) for in-play matches. The relay polls BSD's /events/{id}/incidents/ during a live match and delete-then-inserts the current incident set per match (so a VAR-disallowed goal self-corrects on the next poll). The match page's live region reads this via Supabase Realtime to show goal s… | `public.wc_live_events` |
| [0024_wc_predict_lineup.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0024_wc_predict_lineup.sql) | Clean starting XI for the prediction pass-connections input. BSD stores each player under TWO id-spaces in wc_raw_bsd_lineups (see PR #96): the squad/stats id (also in wc_raw_bsd_squads, links to stats/shots) and a separate lineup-feed id. The squad/stats id-space is the AUTHORITATIVE XI (exactly 11/side, correct formation); the… | `public.get_wc_predict_lineup` |
| [0025_wc_live_ball.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0025_wc_live_ball.sql) | Live ball trajectory for in-play matches. The relay parses BSD's livedata WS frames (~5s tick) — each carries a `coordinates` polyline of recent ball positions + side/situation/commentary — and upserts the LATEST per match (one row, overwritten each tick; no history, so it stays tiny). The match page's live region reads it via R… | `public.wc_live_ball` |
| [0025_wc_player_radar.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0025_wc_player_radar.sql) | 0025_wc_player_radar.sql World Cup 2026 — player radar engine (Sprint 1 of the player-viz work). Mirrors the EPL `mv_player_radar` + `get_player_radar()` pair, but sourced from the WC raw layer and scoped to THIS tournament only (fair, same-competition comparison). One materialized view is the shared engine: the per-player radar… | `get_wc_player_radar`, `refresh_wc_player_radar` |
| [0026_wc_live_snapshots_penalties.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0026_wc_live_snapshots_penalties.sql) | Penalty shootout tally for knockout matches decided on penalties. BSD puts the shootout score in detail.penalty_shootout {home,away} (and a PEN period marker); the relay's clock refresh writes it here so the live region can show the real result, e.g. "1-1 (4-3 pens)" — otherwise a shootout shows only the level score. | ALTER/repair/view/index/policy work; see SQL |
| [0026_wc_player_radar_pass_accuracy.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0026_wc_player_radar_pass_accuracy.sql) | 0026_wc_player_radar_pass_accuracy.sql World Cup 2026 — radar engine v2: add PASS ACCURACY (the "ball-playing" dimension). Supersedes the materialized view from 0025. Rationale: WC has no Understat → no xG Chain / xG Buildup, the classic read on a progressive, distribution-first centre-back. But BSD already gives us `accurate_pa… | `get_wc_player_radar` |
| [0027_wc_player_radar_grant_select.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0027_wc_player_radar_grant_select.sql) | 0027_wc_player_radar_grant_select.sql Expose mv_wc_player_radar for direct anon/authenticated reads — the compare candidate list (Sprint 3) and the Flickstat-Grade leaderboards (Sprint 4) read the MV directly via PostgREST, consistent with the WC "read tables directly via the anon key" pattern. NOTE: a future migration that DROP… | ALTER/repair/view/index/policy work; see SQL |
| [0027_wc_postmatch_shootout_filter.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0027_wc_postmatch_shootout_filter.sql) | WC post-match: exclude penalty-shootout events from match aggregations. A knockout decided on penalties (e.g. Germany–Paraguay, Netherlands–Morocco) leaks shootout events into the post-match viz: WhoScored tags them period='PenaltyShootout' (shootout goals showed up as header scorers + a "90+33'" flurry in the timeline) and BSD … | `public.get_wc_match_flank_stats`, `public.get_wc_match_key_events` |
| [0028_wc_group_top_lineup.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0028_wc_group_top_lineup.sql) | See source filename and SQL implementation. | `public.get_wc_group_top_lineup` |
| [0029_wc_hero_ticker.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0029_wc_hero_ticker.sql) | World Cup 2026 homepage hero ticker RPC. Aggregates tournament-wide macro trends, narratives, and outliers for a live-updating text loop on the homepage. | `public.get_wc_hero_ticker` |
| [0030_wc_player_radar_shrinkage.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0030_wc_player_radar_shrinkage.sql) | 0030_wc_player_radar_shrinkage.sql World Cup 2026 — radar engine v3: reliability-weighted (shrunk) percentiles. Supersedes the materialized view from 0026. BUG: the only sample-size control anywhere in the engine was a binary `minutes >= 90` floor. Above that line every stat became a per-90 RATE and was percentile-ranked with no… | `get_wc_player_radar` |
| [0031_wc_predict_lineup_confirmed_only.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0031_wc_predict_lineup_confirmed_only.sql) | 0031_wc_predict_lineup_confirmed_only.sql World Cup 2026 — tighten get_wc_predict_lineup's squad-membership guard. The scraper (backend/wc/scrapers/bsd.py) now only ever persists a CONFIRMED lineup into wc_raw_bsd_lineups (predicted-lineup rows are rejected at ingestion — see upsert_lineups). This closes the remaining gap: the R… | `public.get_wc_predict_lineup` |
| [0032_wc_player_radar_apps_fix.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0032_wc_player_radar_apps_fix.sql) | 0032_wc_player_radar_apps_fix.sql World Cup 2026 — fix `apps` over-counting unused-substitute rows. Supersedes the materialized view from 0030 (shrinkage logic unchanged). BUG: `apps` was `count(*)` over every wc_raw_bsd_player_stats row for a player, but BSD emits a stats row for every squad member LISTED for a match, including… | `get_wc_player_radar` |
| [0033_wc_top_performers_last3.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0033_wc_top_performers_last3.sql) | get_wc_matchday_heroes now ranks on each player's most recent 3 finished matches instead of their cumulative tournament totals. A player who exploded in the group stage but has gone quiet since was outranking in-form players under the old sum(...)-over-everything version — this makes the hub's "Top Performers" section a form/rec… | `public.get_wc_matchday_heroes` |
| [0034_wc_top_performers_recency_and_totals.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0034_wc_top_performers_recency_and_totals.sql) | get_wc_matchday_heroes fix, round 2. 0033 windowed ranking to each player's last 3 matches but had two bugs: 1. The displayed stat_value was the LAST-3-MATCH sum, not the player's tournament total (e.g. Messi showed "4" goals — his last-3-match sum — when his real tournament total is 7). The last-3 window should only decide WHO … | `public.get_wc_matchday_heroes` |
| [0035_wc_top_performers_by_matchday.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0035_wc_top_performers_by_matchday.sql) | get_wc_matchday_heroes, round 3. 0034's "last 3 finished matches per player, within a 7-day recency window" was a proxy for "who's in current form" — but it let a player coast on a stale performance for up to a week after their team was eliminated (see 0034's own comment). The real ask is simpler and more literal: rank on the to… | `public.get_wc_matchday_heroes` |
| [0036_wc_top_performers_two_day_window.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0036_wc_top_performers_two_day_window.sql) | get_wc_matchday_heroes, round 4. 0035's single-matchday window was too narrow: on a day with a scoreless/assist-less match (e.g. a 0-0 knockout decided on penalties), NO player has form_g > 0 or form_a > 0, so the 'scorer' and 'creator' subqueries return zero rows and those categories silently vanish from the carousel entirely (… | `public.get_wc_matchday_heroes` |
| [0037_wc_fun_facts.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0037_wc_fun_facts.sql) | World Cup 2026 homepage hero ticker, take 2. get_wc_hero_ticker (0029) fed the hub's rotating ticker with analytics jargon (xA per 90, progressive passes, avg press height, xG delta) — accurate, but unreadable to a casual fan. Replaces it with plain "did you know?" facts anyone can understand at a glance: goals so far, fastest g… | `public.get_wc_fun_facts` |
| [0038_wc_qf_facts.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0038_wc_qf_facts.sql) | World Cup 2026 quarterfinalist facts. Additive to get_wc_fun_facts (0037) — the tournament-wide records (biggest win, youngest scorer, etc.) stay true forever regardless of who's eliminated, so they're kept as-is. This adds a second, narrower set scoped to ONLY the 8 teams currently in the quarter-finals, for ticker facts that b… | `public.get_wc_qf_facts` |
| [0039_fuzzy_search.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0039_fuzzy_search.sql) | Typo-tolerant (fuzzy) search for the /search bar. Plain ILIKE '%q%' substring matching can't survive misspellings: "haland" never matches the stored "haaland". This migration adds trigram similarity (pg_trgm) over the accent-stripped, lowercased `normalized_name` columns so a misspelled or accent-free query still surfaces the ri… | `public.search_players`, `public.search_teams`, `public.search_wc_players`, `public.search_wc_teams` |
| [0039_wc_top_performers_latest_match.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0039_wc_top_performers_latest_match.sql) | get_wc_matchday_heroes, round 5. 0036's two-day window made sense mid- tournament (several matches a day; a 0-0 pens matchday would otherwise blank the scorer/creator categories). At the semis/final stage there's ONE headline match at a time, and a day-based window can't isolate it: both semi-finals landed on the same IST calend… | `public.get_wc_matchday_heroes` |
| [0040_wc_team_ppda.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0040_wc_team_ppda.sql) | World Cup 2026 — add PPDA (Passes Per Defensive Action) to get_wc_team_analytics. PPDA measures pressing intensity, distinct from press_height (WHERE a team wins the ball back): it's how many passes the opponent is allowed to complete in their own defensive+middle two-thirds before this team commits a defensive action there. Low… | `public.get_wc_team_analytics` |
| [0041_wc_player_scatter_pressing.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0041_wc_player_scatter_pressing.sql) | World Cup 2026 — add a "High Press Actions" column to get_wc_player_scatter for the scatter's Pressing Leaderboard preset. Deliberately named "Successful Defensive Actions" in the attacking third, not "Pressures" — WhoScored/Opta has no event for a press attempt that doesn't end in a tackle/interception/ recovery, so this only c… | `public.get_wc_player_scatter` |
| [0042_wc_player_radar_high_press.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0042_wc_player_radar_high_press.sql) | World Cup 2026 — add a dedicated "High Press" percentile to mv_wc_player_radar, separate from the existing general defensive-workrate percentiles (tackles/ interceptions/recoveries). Same definition as get_wc_player_scatter's high_press_actions: successful Tackle/Interception/BallRecovery events won in the attacking third (x >= … | `public.get_wc_player_radar` |
| [0043_wc_match_recap.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0043_wc_match_recap.sql) | Original written match-recap copy for finished WC matches. Fixes an AdSense "low value content" rejection — the match pages were pure stat/data widgets with zero original prose. Nullable: only finished matches get one, and only as each batch is written + reviewed (see project memory wc-match-recap-data-sources for the batching p… | ALTER/repair/view/index/policy work; see SQL |
| [0044_competition_dimension.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0044_competition_dimension.sql) | Sprint 0 / 1 of N — the competition dimension. Flickstat is going from one competition (Premier League 2025/26) to six: the top 5 European leagues + the Champions League, with 2025/26 kept browseable alongside 2026/27. This migration introduces the dimension ONCE, sized for every competition we expect to carry, so adding La Liga… | `public.competitions`, `public.seasons`, `public.team_competition_seasons` |
| [0045_matches_competition_fk.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0045_matches_competition_fk.sql) | Sprint 0 / 2 of N — point `matches` at the competition dimension. `matches` already carries `competition` and `season` as free text ('Premier League' / '2025'), which is how one league got away with it. With six competitions and two seasons live at once, text matching stops being safe: it can't express "Arsenal's Champions Leagu… | ALTER/repair/view/index/policy work; see SQL |
| [0046_raw_profiles_season_competition_key.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0046_raw_profiles_season_competition_key.sql) | Sprint 0 / 3 of N — make the season-aggregated profile tables multi-season and multi-competition safe. THIS ONE IS BLOCKING. `raw_understat_player_profiles` and `raw_whoscored_player_profiles` hold SEASON-AGGREGATED stats (games, minutes, goals, xG, xGChain...) keyed on the provider's GLOBAL player id and nothing else: PRIMARY K… | ALTER/repair/view/index/policy work; see SQL |
| [0047_events_competition_denorm.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0047_events_competition_denorm.sql) | Sprint 0 / 4 of N — denormalize competition + season onto the event table. `raw_whoscored_events_players` is the hot table behind nearly every visualization: heatmaps, pass networks, shot maps, pressing zones, PPDA, the scatter tool. It holds 576,430 rows for ONE league-season today. Five leagues plus the Champions League across… | ALTER/repair/view/index/policy work; see SQL |
| [0048_position_bucket.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0048_position_bucket.sql) | Sprint 0 / 5 of N — one trustworthy position bucket. `players.position` is free text carrying at least three different vocabularies: Transfermarkt labels ('Centre-Back', 'Right Winger'), WhoScored short codes ('S', 'D S', 'F M', 'GK'), and compound strings ('Defender (Centre, Right), Defensive Midfielder (C)'), plus nulls. Every… | `public.normalize_position_bucket` |
| [0049_competition_presentation.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0049_competition_presentation.sql) | Sprint 2 / 1 — give competitions the fields the frontend actually needs, so the UI can stop hardcoding them. The frontend currently carries its own league list in lib/constants/leagues.ts: slug ids, accent colours, and a `live: false` boolean per league. That's a fourth copy of the competition registry (after config.settings.COM… | `public.get_competitions` |
| [0050_club_player_radar_grades.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0050_club_player_radar_grades.sql) | Sprint 2 / 2 — rebuild mv_player_radar so Flickstat Grades work for club football, across competitions, and from the opening weeks of a season. Grades were built for the World Cup only. The engine itself (lib/utils/wc/grades.ts) is pure TypeScript over a percentile map, so nothing about it is tournament-specific — it just needs … | `public.get_player_percentile_pool`, `public.get_player_radar` |
| [0051_tm_raw_season_stamps.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0051_tm_raw_season_stamps.sql) | Stamp the Transfermarkt raw tables with the competition-season they were observed in — the missing field that let the resolver invent transfers. WHAT WENT WRONG (2026-08-22) raw_transfermarkt_players is a current-state snapshot with no notion of WHEN a row was true, and raw_transfermarkt_teams had no season either. tm_club_to_te… | ALTER/repair/view/index/policy work; see SQL |
| [0052_get_competitions_security_definer.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0052_get_competitions_security_definer.sql) | get_competitions() must run as definer, or has_data is always false. The function derives has_data by counting matches for the competition's current season — the whole point being that a league lights up on its own when its first scrape lands, instead of someone hand-flipping a `live` boolean in lib/constants/leagues.ts. It ship… | `public.get_competitions` |
| [0052b_player_radar_position_median.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0052b_player_radar_position_median.sql) | Add a positional median to get_player_radar, for the Full radar's reference overlay. WHY A MEDIAN NEEDS A DIFFERENT SCOPE THAN THE AXIS The radar plots percentile ranks, so the median of the pool an axis is ranked against is 50 on every axis, by construction — a circle, which the chart already draws as its 50-ring. An overlay of… | `public.get_player_radar` |
| [0053_player_role_pools.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0053_player_role_pools.sql) | Grade players against their own role, not a four-bucket approximation of it. THE PROBLEM mv_player_radar pools percentiles into four buckets — Goalkeeper, Defender, Midfielder, Forward. "Forward" holds both wingers and centre-forwards, and those are different jobs. Grading them against one another produces a verdict nobody would… | `public.get_player_role_percentile_pool`, `public.normalize_player_role` |
| [0054_refresh_role_radar.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0054_refresh_role_radar.sql) | Keep the role-pooled percentiles in step with the radar they derive from. mv_player_role_radar (0053) re-ranks mv_player_radar's per-90 rates within a fine-grained role. It is downstream, so refreshing it BEFORE its source would rank last scrape's numbers — Flickstat Grades would silently serve a season-old verdict while every o… | `public.refresh_all_caches` |
| [0055_derive_display_season.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0055_derive_display_season.sql) | Stop asking a human which season is current. get_competitions() picked the season flagged seasons.is_current, and that flag is hand-maintained. It was already wrong: EPL had 2025/26 flagged current while every other competition had 2026/27, so the moment the first 2026/27 Premier League match landed the leagues page would still … | `public.get_competitions` |
| [0056_display_matches_view.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0056_display_matches_view.sql) | One definition of "which season are we showing", shared by every reader. get_competitions() (0055) already derives it. The hub RPCs did not — they read public.matches with no competition or season filter at all, which works only while the table holds exactly one competition-season. That is about to stop being true, and NOT becau… | `public.display_season_id` |
| [0057_scope_fixtures_results.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0057_scope_fixtures_results.sql) | Scope fixtures and results to one competition-season. Both read public.matches unfiltered, so "recent results" would show last season's final day next to this season's opener, and "upcoming fixtures" would mix leagues once La Liga lands. The old single-argument signatures are DROPPED, not left alongside. A create-or-replace with… | `public.get_recent_results`, `public.get_upcoming_fixtures` |
| [0058_scope_league_standings.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0058_scope_league_standings.sql) | Scope the league table to one competition-season, and to teams that actually played in it. ALREADY LIVE BUG: the standings iterated every row in `teams` and LEFT JOINed results, so any canonical team with no matches appeared on zero points. When the resolver created Ipswich, Coventry and Hull for 2026/27, the 2025/26 Premier Lea… | `public.get_league_standings` |
| [0058b_drop_standings_zero_arg.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0058b_drop_standings_zero_arg.sql) | The pre-existing zero-argument get_league_standings() survived 0058, because that migration used create-or-replace with a NEW signature rather than replacing the old one. Postgres treated it as a second overload, so a no-argument call matched both: "function is not unique". Same failure mode as get_player_radar(uuid) in 0050. Ad… | ALTER/repair/view/index/policy work; see SQL |
| [0059_scope_team_form_table.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0059_scope_team_form_table.sql) | Scope the form guide to one competition-season. "Last five" was computed across every match in the table, so with two seasons present a team's form would run backwards from this season's opener into last season's run-in — the W-D-L string silently spanning a summer. Reading v_display_matches confines it to the season on screen. … | `public.get_team_form_table` |
| [0060_scope_team_xg_table.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0060_scope_team_xg_table.sql) | Scope the xG table to one competition-season. Same unscoped read of `matches` as the standings and form guide: with two seasons present, xG for and against would accumulate across both, so a team's over/underperformance would be measured over 76 games. Only the `linked` CTE changes — it now reads v_display_matches and filters on… | `public.get_team_xg_table` |
| [0061_display_profile_views.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0061_display_profile_views.sql) | Season-scoped reads of the raw player-profile tables. Migration 0046 re-keyed both profile tables by (player, season, competition) — correctly, so a player can have a row per season. Sixteen reader functions were never updated: they still join on player id alone. JOIN raw_understat_player_profiles us ON us.player_id_us = pei.ext… | ALTER/repair/view/index/policy work; see SQL |
| [0062_repoint_profile_readers.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0062_repoint_profile_readers.sql) | Repoint every club reader of the raw profile tables at the season-scoped views from 0061. Sixteen functions join raw_understat_player_profiles / raw_whoscored_player_profiles on player id alone. Those tables are keyed (player, season, competition) since 0046, so on the first 2026/27 scrape every returning player gains a second r… | ALTER/repair/view/index/policy work; see SQL |
| [0063_fix_arsenal_tm_alias.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0063_fix_arsenal_tm_alias.sql) | Arsenal's team page has been serving an empty squad. team_external_ids stores each provider's own name for a club — Liverpool is "Liverpool FC" to Transfermarkt and "Liverpool" to WhoScored, and both rows exist. Arsenal's Transfermarkt row said "Arsenal". The 2026-08-22 resolver run rewrote every Arsenal player's provider_team_n… | ALTER/repair/view/index/policy work; see SQL |
| [0064_fix_team_external_tm_ids.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0064_fix_team_external_tm_ids.sql) | TM-001 was still living in team_external_ids. The eight-club rotation that corrupted the Transfermarkt club ids — fixed in club discovery, then again in the raw player rows — also went into the canonical team mappings when the team resolver first ran: Brentford FC -> 1132 (1132 is Burnley) Fulham FC -> 1148 (1148 is Brentford) A… | ALTER/repair/view/index/policy work; see SQL |
| [0065_prune_stale_team_participation.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0065_prune_stale_team_participation.sql) | Remove clubs from a competition-season they never played in. team_competition_seasons said the 2026/27 Premier League had 23 members. The team resolver read every row of raw_transfermarkt_teams — which at the time still held the relegated three alongside the current twenty — and recorded each as a participant. Season scoping is … | ALTER/repair/view/index/policy work; see SQL |
| [0066_scope_leaderboards_to_competition.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0066_scope_leaderboards_to_competition.sql) | Make the league-wide leaderboards selectable by competition. 0061/0062 scoped these to a SEASON, which stopped the fan-out. They were still not scoped to a COMPETITION: they read v_display_us_profiles, which carries every competition's display season. Today that is one league and the answer is right by accident. The moment La Li… | `public` |
| [0067_scope_gameweek_leaders.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0067_scope_gameweek_leaders.sql) | Scope the gameweek leaders to one competition. All five read public.matches unfiltered, twice: once in a `win` CTE that takes MAX(match_date) to find the latest matchday, and once for the matches inside that window. The date window made this look safe — a lookback naturally lands on recent fixtures — but the CTE is the problem. … | `public` |
| [0068_tm_contract_expiry.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0068_tm_contract_expiry.sql) | Contract expiry from Transfermarkt. Nullable and expected to be null for a long while. It is only readable from a player's profile page, and a --squads-only run deliberately skips those for players it already knows — so existing players stay null until a full profile pass runs. New signings get it immediately, because their prof… | ALTER/repair/view/index/policy work; see SQL |
| [0069_player_by_slug_contract.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0069_player_by_slug_contract.sql) | Surface contract expiry on the player page. get_player_by_slug already joins raw_transfermarkt_players for market value, so this is one more column off a join that exists. Added beside market_value_tm because they are the same kind of fact — Transfermarkt's view of a player's standing at a club — and belong together in the UI. W… | ALTER/repair/view/index/policy work; see SQL |
| [0070_get_player_role_grade.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0070_get_player_role_grade.sql) | One player's role percentiles, plus where they sit among their peers. The player page doesn't know which competition it is showing — it is addressed by slug alone. Rather than teaching it, this resolves the player's own competition-season from mv_player_role_radar and returns the percentile map the grade engine needs. role_size … | `public.get_player_role_grade` |
| [0071_grade_min_minutes.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0071_grade_min_minutes.sql) | Scale the grade minutes floor to how far the season has actually got. The leaderboards and tier list use a flat 900-minute floor. That is right in May and useless in August: after matchday one the maximum anyone has played is 90, so a flat 900 excludes every player in the competition and the grade sections render empty until rou… | `public.grade_min_minutes` |
| [0072_understat_matches_competition.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0072_understat_matches_competition.sql) | raw_understat_matches has no competition column, so the match resolver cannot tell one league's matches from another's. It loads EVERY Understat match, and stamps each orphan with whatever --competition the caller passed. Running it for EPL 2026 therefore created nineteen canonical matches all labelled Premier League — eleven of… | ALTER/repair/view/index/policy work; see SQL |
| [0073_repair_mislabelled_laliga_matches.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0073_repair_mislabelled_laliga_matches.sql) | Move the eleven La Liga matches out of the Premier League. Created by a step 9 run invoked as --competition EPL: the match resolver loads every Understat match regardless of league and stamps orphans with the competition it was told, so La Liga's opening weekend was written into the English league table. Alaves vs Getafe, Espany… | ALTER/repair/view/index/policy work; see SQL |
| [0074_merge_duplicate_laliga_matches.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0074_merge_duplicate_laliga_matches.sql) | Merge the eleven duplicate La Liga matches into one canonical row each. Every played La Liga match existed TWICE: once created from Understat on 2026-08-23 (the mislabelled batch repaired by 0073), and once created from WhoScored on 2026-08-24 when step 3 finally delivered the fixture list. The resolver reported "US cross-linked… | ALTER/repair/view/index/policy work; see SQL |
| [0075_whoscored_match_scores.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0075_whoscored_match_scores.sql) | Record WhoScored's own full-time score on the raw match row. A match's score had exactly ONE source, and it was not the master provider: match_resolver filled it from Understat only. WhoScored gives us 1,400+ events per match within minutes of full time; Understat lands hours later. Between those two points a finished match rend… | ALTER/repair/view/index/policy work; see SQL |
| [0076_whoscored_own_goal_flag.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0076_whoscored_own_goal_flag.sql) | Keep WhoScored's OwnGoal qualifier instead of discarding it. WhoScored files a goal event under the team of the player who put the ball in, which for an own goal is the team that CONCEDED. Brighton 4-0 Aston Villa is stored as four goal events, one of them tagged Aston Villa: Lindelof's own goal in the 7th minute, indistinguisha… | ALTER/repair/view/index/policy work; see SQL |
| [0077_merge_duplicate_players.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0077_merge_duplicate_players.sql) | Merge 34 duplicate canonical players into the records they belong to. Two distinct causes, found together and fixed together. GROUP A - 22 Understat-only records Understat writes short forms and bare surnames: "Kepa" for Kepa Arrizabalaga, "Gimenez" for Jose Maria Gimenez, "Alex Grimaldo" for Alejandro, "Mat Ryan" for Mathew. Ph… | ALTER/repair/view/index/policy work; see SQL |
| [0078_backfill_whoscored_scores.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0078_backfill_whoscored_scores.sql) | Backfill WhoScored's full-time scores for matches already scraped. 0075 added the columns and taught the scraper to fill them, but the first run filled none of them: it read the score via read_events(output_fmt="raw"), which returns only the events array and not the home/away objects the score lives in. The scraper is fixed, but… | ALTER/repair/view/index/policy work; see SQL |
| [0079_match_external_ids_anon_read.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0079_match_external_ids_anon_read.sql) | match_external_ids has had RLS enabled with zero policies since it was created — every other bridge table has an anon-read policy (see player_external_ids' "Allow public read access to player_external_ids" and raw_understat_shots_players' "anon_read_shots"), this one just never got one. With RLS enabled and no matching policy, P… | ALTER/repair/view/index/policy work; see SQL |
| [0079_team_provider_aliases.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0079_team_provider_aliases.sql) | Give La Liga's clubs (and England's promoted three) their WhoScored and Understat names, so the league table stops losing most of its teams. SYMPTOM get_league_standings('LALIGA') returned 4 clubs of 20. get_league_standings('EPL') returned 17 of 20. Same for get_team_form_table and get_team_xg_table. CAUSE Those functions join … | ALTER/repair/view/index/policy work; see SQL |
| [0080_team_analytics_cache_rls.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0080_team_analytics_cache_rls.sql) | Close the one table in the schema with row-level security switched off. team_analytics_cache was the only table where RLS was disabled. The anon key ships inside the website and anyone can read it out of the browser, so for this table alone that key could read, write and delete at will. The contents are derived and regenerable, … | ALTER/repair/view/index/policy work; see SQL |
| [0081_backfill_current_team_id.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0081_backfill_current_team_id.sql) | Give players their current club back. players.current_team_id was populated ONCE, on 2026-03-22, and never written again. No scraper, resolver step or migration has touched it since. By late August that left it in two bad states at the same time: NULL for 760 of 1,281 players — every player created after that date, which is the … | ALTER/repair/view/index/policy work; see SQL |
| [0082_wc_team_analytics_cache.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0082_wc_team_analytics_cache.sql) | Give the World Cup team analytics the same protections the club version has. SYMPTOM Every `npm run build` logged this, seven or eight times: getWcTeamAnalytics RPC failed for <uuid>: canceling statement due to statement timeout. Returning null to prevent build failure. Those nations' pages have been shipping with no press map, … | `public.get_wc_team_analytics`, `public.wc_team_analytics_cache` |
| [0083_scope_ws_profiles_by_competition.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0083_scope_ws_profiles_by_competition.sql) | Scope the WhoScored profile join to the competition being asked about. SYMPTOM CI and `npm run build` both died prerendering a league hub: getTopScorers RPC failed: canceling statement due to statement timeout getGameweekTopGoalkeeper RPC failed: canceling statement due to ... Error occurred prerendering page "/leagues/premier-l… | `public.get_gameweek_top_goalkeeper`, `public.get_season_player_scatter`, `public.get_top_creators`, `public.get_top_defensive_workhorses`, `public.get_top_dribblers`, `public.get_top_scorers` |
| [0084_kickoff_utc.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0084_kickoff_utc.sql) | Keep the kickoff time we have always been throwing away. Fixture cards show a date and no time. The reason is not that the time is unavailable -- it is that three separate layers each store a DATE. WHERE IT WAS LOST WhoScored's schedule feed carries a kickoff for every match, played or not: "startTime": "2026-01-01T17:30:00" soc… | ALTER/repair/view/index/policy work; see SQL |
| [0085_kickoff_utc_rpcs.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0085_kickoff_utc_rpcs.sql) | Carry kickoff_utc out to the fixture and result lists. 0084 added the column and the scraper fills it. This is the read path: the display view, then the two RPCs the home page's Matchweek section calls. ORDERING NOW HAS A REAL ANSWER Both functions ordered by match_date alone, so the four fixtures on a Saturday came back in what… | `public.get_recent_results`, `public.get_upcoming_fixtures` |
| [0086_kickoff_utc_remaining_rpcs.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0086_kickoff_utc_remaining_rpcs.sql) | Finish carrying kickoff_utc to every producer of MatchWithTeams. 0085 widened get_upcoming_fixtures and get_recent_results, which are what the home page's Matchweek section calls. But the frontend type they populate -- types/team.ts MatchWithTeams -- is shared with two more RPCs that were left behind: get_team_matches the team p… | `public.get_matches_by_month`, `public.get_team_matches` |
| [0087_player_season_scope.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0087_player_season_scope.sql) | Give the player page a season to be scoped to, and a list to switch between. THE PROBLEM THESE TWO FUNCTIONS EXIST TO FIX Nine of the player page's RPCs read raw_whoscored_events_players with no season filter at all: the shot map, heatmap, pass map, defensive actions, touch events, event stats, appearance stats, goalkeeper event… | `public.get_player_seasons`, `public.player_default_scope` |
| [0088_scope_player_event_rpcs.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0088_scope_player_event_rpcs.sql) | Scope the player page's event visualisations to one season. Part 1 of 2. These six read raw_whoscored_events_players and had no season filter, so every one of them has been rendering 2025/26 and 2026/27 on the same canvas. See 0087 for the numbers and the reasoning behind player_default_scope(). THE PATTERN, ONCE, SO THE SIX DIF… | `public.get_goalkeeper_events`, `public.get_player_defensive_actions`, `public.get_player_heatmap`, `public.get_player_long_ball_stats`, `public.get_player_passes`, `public.get_player_touch_events` |
| [0089_scope_player_shots_and_appearances.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0089_scope_player_shots_and_appearances.sql) | Scope the player page's shot map, filtered heatmap and appearance counts. Part 2 of 3. Same scope CTE and the same reasoning as 0088; see 0087 for why NULL means "this player's most recent season" rather than "all seasons". TWO TABLES HERE CANNOT BE SCOPED DIRECTLY raw_understat_shots_players carries only match_id_us, and raw_wh… | `public.get_player_appearance_stats`, `public.get_player_heatmap_filtered`, `public.get_player_shots` |
| [0090_scope_goalkeeper_match_stats.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0090_scope_goalkeeper_match_stats.sql) | Scope the goalkeeper card's match stats to one season. Part 3 of 3 for the event-driven RPCs. Same scope CTE as 0088/0089; see 0087 for why NULL resolves to the player's most recent season rather than to every season at once. Unscoped, a keeper's clean-sheet count was a career-to-date total across every season we hold, printed o… | `public.get_goalkeeper_match_stats` |
| [0091_scope_player_event_stats.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0091_scope_player_event_stats.sql) | Scope the player page's aggregate event stats to one season. The last of the eleven. Same scope CTE as 0088-0090; see 0087 for the reasoning. This one drives the Advanced Stats panel -- passes, tackles, aerials, cards, crosses, box entries -- so unscoped it was printing a two-season career total under a heading that reads as cur… | `public.get_player_event_stats` |
| [0092_team_season_scope.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0092_team_season_scope.sql) | Team-page season scope (PR #190 §3 follow-up) Same pattern as 0087_player_season_scope.sql, for teams. NULL always means "most recent season with data", never "all seasons" -- see that migration's comment for why this direction is deliberate (fail-safe: a forgetful caller gets the right shape of answer for a possibly-wrong seaso… | `public.get_team_seasons`, `public.team_default_scope` |
| [0093_scope_team_position_and_matches.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0093_scope_team_position_and_matches.sql) | Scope get_team_position_history and get_team_matches (PR #190 §3) get_team_position_history's default arg was `p_season text DEFAULT '2025'` -- it *looked* season-aware because it already had a season parameter, which is exactly why nobody noticed the frontend (lib/queries/team.ts) never passed it. It also hardcoded `m.competiti… | `public.get_team_matches`, `public.get_team_position_history` |
| [0094_team_analytics_cache_schema.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0094_team_analytics_cache_schema.sql) | Widen team_analytics_cache to a per-season key (PR #190 §3) get_team_analytics is about to gain a season argument (0095). Its cache was keyed on lens_team_id alone (PRIMARY KEY (lens_team_id)), which means once seasons are switchable, a request for one season would serve another season's cached blob for up to 12 hours -- a new c… | ALTER/repair/view/index/policy work; see SQL |
| [0095_scope_team_analytics_and_formation.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0095_scope_team_analytics_and_formation.sql) | Scope get_team_analytics and get_team_formation (PR #190 §3) get_team_analytics referenced raw_whoscored_events_players 7 times with no season/competition filter: chance creation (1), goal timing (2: the goal-band query + its own match-id subquery), pass network (3: player_passes + pass_pairs' two sides), pressing zones (1). get… | `public.get_team_analytics`, `public.get_team_formation` |
| [0096_scope_scatter_dribbles.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0096_scope_scatter_dribbles.sql) | Make switching league on the home page fast. Toggling between the Premier League and La Liga took several seconds on desktop and mobile. It looked like "the home page does a lot of work", which would point at caching. It is not: of the nine RPCs the hub calls, ONE accounts for 92% of the time. get_season_player_scatter 5,503 ms … | `public.get_season_player_scatter` |
| [0097_scope_matches_by_month.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0097_scope_matches_by_month.sql) | Let the matches calendar say which competition it is showing. /matches renders a month of fixtures and called get_matches_by_month(yr, mo), which had no competition parameter at all. It returned every match in that month from every competition we hold, merged, with nothing in the row saying which was which — while the page's own… | `public.get_matches_by_month` |
| [0099_ws_player_ids_with_events.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0099_ws_player_ids_with_events.sql) | Stop the resolver downloading the events table to answer a DISTINCT. load_ws_lineup_only_players() decides which lineup-only players are worth creating: a player only ever renders as "Unknown" because an EVENT of his needed attributing, so players with no events need no canonical record. It answered "which players have events?" … | `public.get_ws_player_ids_with_events` |
| [0100_scope_team_comparison_tables.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0100_scope_team_comparison_tables.sql) | Stop a Premier League club being ranked against La Liga. The team analytics tab has two league-wide comparison panels -- Press Height and Foul DNA. On Manchester City's page, Press Height read: LEAGUE PRESSING TABLE - 2025/26 Avg x of successful defensive actions - All 37 teams 1 Arsenal 41.6 2 Elche CF 40.9 3 Manchester City 40… | `public.get_team_analytics` |
| [0101_laliga_whoscored_aliases.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0101_laliga_whoscored_aliases.sql) | Put Real Madrid back in the La Liga tables. 0100 scoped the two comparison panels to one competition-season, and the La Liga press table came back with 14 clubs instead of 20. The six that vanished were never really there -- the unscoped view had simply been large enough to hide the hole. Every WhoScored-derived panel resolves a… | ALTER/repair/view/index/policy work; see SQL |
| [0102_player_season_stats.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0102_player_season_stats.sql) | Make the season toggle on a player page change the numbers. Bruno Fernandes, 2025/26 tab: GOALS 0 ASSISTS 0 xA 0.2 KEY PASSES 133 GOALS 0 - 0.00 per 90 - P88 vs 122 midfielders "Top 12% of 122 midfielders - comfortably clear of the positional median." He scored 9 and assisted 21 that season. The percentile is right; the number i… | `public.get_player_season_stats` |
| [0103_relegated_clubs_league.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0103_relegated_clubs_league.sql) | Stop calling three relegated clubs Premier League clubs. teams.league lists 23 clubs as 'Premier League'. A league has twenty. The three extra are Burnley, West Ham and Wolves, relegated after 2025/26. Coventry City, Hull City and Ipswich Town came up in their place and were correctly marked -- so the promoted side of the swap w… | ALTER/repair/view/index/policy work; see SQL |
| [0104_scatter_one_row_per_player.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0104_scatter_one_row_per_player.sql) | One dot per player in the season scatter. Dropping the scatter's minutes floor (so it renders at all two matchdays into 2026/27) brought two players into the population that the 450' floor had been hiding, and React started warning: Encountered two children with the same key 055c4a04-... Isco d1a67866-... Rodri They are not dupl… | `public.get_season_player_scatter` |
| [0105_remove_misresolved_player_ids.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0105_remove_misresolved_player_ids.sql) | Give Alberto Risco and Javier Rodriguez their identities back. Three rows in player_external_ids point a provider id at the wrong person. The resolver's name matcher fell back to plain string containment, which ignores word boundaries, so a shared run of letters was enough to call two people the same: "isco" is inside "alberto r… | ALTER/repair/view/index/policy work; see SQL |
| [0106_fpl_foundation.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0106_fpl_foundation.sql) | Fantasy Premier League — raw layer + change history. First FPL tables on the platform. Feeds the injury record and price-change history; identity is bridged onto canonical `players` by the resolver via player_external_ids(provider='fpl'), so nothing here carries a lens id. THE ONE DECISION TO GET RIGHT: KEY ON `code`, NEVER ON `… | `public.fpl_price_changes`, `public.fpl_status_changes`, `public.raw_fpl_elements`, `public.raw_fpl_events`, `public.raw_fpl_fixtures`, `public.raw_fpl_teams` |
| [0106_profiles_fpl_manager_id.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0106_profiles_fpl_manager_id.sql) | Fantasy — link a Fantasy Premier League team to a FlickStat account. The fantasy flow needs to know WHICH squad to give suggestions against, and the only stable handle FPL exposes is the entry ("manager") id from fantasy.premierleague.com/entry/<id>/. It lives on profiles because that is the one row-per-user table (there is no s… | ALTER/repair/view/index/policy work; see SQL |
| [0107_fpl_daily_series_and_lookups.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0107_fpl_daily_series_and_lookups.sql) | FPL foundation, part 2: the daily time series + the reference data 0106 left out. WHY THIS EXISTS: raw_fpl_elements IS LATEST-STATE ONLY. One row per player, overwritten every run. Today's ownership, price and news are in it; yesterday's are gone. 0106 covered that for the two things that move in DISCRETE STEPS -- price (fpl_pri… | `public.fpl_game_daily`, `public.fpl_player_daily`, `public.raw_fpl_chips`, `public.raw_fpl_element_types`, `public.raw_fpl_phases` |
| [0108_fpl_element_history.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0108_fpl_element_history.sql) | FPL foundation, part 3: per-gameweek and past-season history. Fed by scrapers/fpl_history.py sweeping element-summary/{id}/ for every player, on its own WEEKLY workflow rather than the nightly one -- ~650 requests and ~6.5 minutes, against two requests and 15 seconds for the nightly job, for data that only changes when matches a… | `public.raw_fpl_element_history`, `public.raw_fpl_element_history_past` |
| [0109_fpl_read_layer.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0109_fpl_read_layer.sql) | FPL read layer — the only way the site sees FPL data. The raw_fpl_* tables are RLS-enabled with NO policies (see 0106), matching the club raw layer: service-role writes and reads, nothing exposed to anon or authenticated. So every frontend read goes through a SECURITY DEFINER function here, exactly as the rest of the club flow a… | `public.get_fpl_fixture_ticker`, `public.get_fpl_injury_list`, `public.get_fpl_price_changes`, `public.get_fpl_set_piece_takers` |
| [0110_fpl_player_pool.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0110_fpl_player_pool.sql) | The workhorse FPL read: every player with what a browse/filter/compare UI needs, in one round trip. 0109 added four narrow lists (injuries, prices, fixtures, set pieces). None of them is the table a fantasy page is actually built around, which meant the read layer looked complete while the main view was still unbuildable. Carrie… | `public.get_fpl_player_pool` |
| [0111_ws_profiles_bio_attempted_at.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0111_ws_profiles_bio_attempted_at.sql) | Distinguish "we opened his profile and there was no bio" from "we never got in". PR #208 made the resume check treat a row with a null dob_ws as not-done, which is what recovered the four clubs whose profile visits had all failed (Chelsea, Fulham, Barcelona, Osasuna — 74 players with rows but no bio). But that fix was only half … | ALTER/repair/view/index/policy work; see SQL |
| [0112_laliga_whoscored_real_team_names.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0112_laliga_whoscored_real_team_names.sql) | Six La Liga clubs were invisible to every match RPC that identifies a side by WhoScored team name. team_external_ids.external_id for provider='whoscored' holds the team NAME, not a numeric id. That is the convention the match RPCs rely on: JOIN team_external_ids tei ON tei.provider = 'whoscored' AND tei.external_id = e.team_name… | ALTER/repair/view/index/policy work; see SQL |
| [0113_one_percentile_threshold.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0113_one_percentile_threshold.sql) | One minutes floor, one pool minimum, and no grade borrowed from last season. Three surfaces showed percentiles and each one decided eligibility for itself, so the same player could be above the bar in one place and below it in another on the same page: key-numbers percentiles mv_player_radar's own floor 270 mins radar chart RADA… | `public.get_player_radar`, `public.get_player_role_grade` |
| [0114_unmap_alberto_risco_from_isco.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0114_unmap_alberto_risco_from_isco.sql) | Alberto Risco (Getafe, born 2005) was mapped onto Isco (Real Betis, born 1992). Two different people, one canonical player. HOW IT WAS FOUND, because the method matters more than the row. Lowering the percentile minutes floor in 0115 made more players qualify for mv_player_radar, and rebuilding its unique index then failed: coul… | ALTER/repair/view/index/policy work; see SQL |
| [0115_adaptive_percentile_floor.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0115_adaptive_percentile_floor.sql) | Make the minutes floor move with the season instead of being a number someone has to remember to change. 0113 set a flat 900. That is the right bar for a finished season and the wrong one for a season four games old: nothing clears it, so every player profile sits empty until roughly GW10. The obvious fix — drop it to 450 for no… | `public.get_percentile_floor`, `public.percentile_minutes_floor` |
| [0116_player_seasons_carry_club.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0116_player_seasons_carry_club.sql) | Say which club a season's stats were earned at. A player page shows ONE identity and ONE season's numbers, and until now nothing connected the two. Gabriel Jesus reads "Gabriel Jesus · FC Barcelona" in the header and "3 goals, 14 matches" immediately beneath it. Both are true and the pairing is not: those are Arsenal's numbers f… | `public.get_player_seasons` |
| [0117_fpl_squad_reads.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0117_fpl_squad_reads.sql) | FPL squad reads — what /fantasy/team needs and 0109/0110 do not provide. Numbered 0117, not 0112: `0106` is used TWICE in this directory (0106_fpl_foundation.sql and 0106_profiles_fpl_manager_id.sql, both applied). Highest number in the tree is 0116. Do not renumber the existing pair. THE GAP THIS CLOSES. A manager's squad arriv… | `public.get_fpl_chips`, `public.get_fpl_fixture_ticker`, `public.get_fpl_players_by_element_ids` |
| [0118_fpl_squad_team_code.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0118_fpl_squad_team_code.sql) | get_fpl_players_by_element_ids: return the club's stable FPL code. AN OMISSION IN 0117, found while wiring the squad view up. 0117 added `fpl_team_code` to get_fpl_fixture_ticker specifically so the fixture pill could join a squad to its fixtures on a code rather than on a club name — and then did not return that code from the s… | `public.get_fpl_players_by_element_ids` |
| [0119_fpl_squad_team_colour.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0119_fpl_squad_team_colour.sql) | get_fpl_players_by_element_ids: return the club's primary colour. For the squad card's colour wash. The card carries a top-to-bottom gradient in the club's own colour behind the player's cutout, which needs a hex per pick and has nowhere else to get one: `raw_fpl_teams` carries FPL's names and codes but no branding, and the pitc… | `public.get_fpl_players_by_element_ids` |
| [0120_fpl_element_ict_and_scoring.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0120_fpl_element_ict_and_scoring.sql) | raw_fpl_elements: hoist the ICT block and the rest of the scoring counters out of raw_json into real columns. FOR THE REPLACEMENT-SUGGESTIONS TABLE (frontend/FPL_REPLACEMENT_SUGGESTIONS_PLAN.md §0.3). That table shows every number FPL publishes about a player side by side with every other candidate in his position, and roughly h… | ALTER/repair/view/index/policy work; see SQL |
| [0120_percentile_floor_cache.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0120_percentile_floor_cache.sql) | Stop the nightly cache refresh timing out, and give back the headroom 0115 spent. The La Liga pipeline failed on 6 and 7 September, both times identically: FAILED Database cache refresh failed: 'canceling statement due to statement timeout', code 57014 It last succeeded on 5 September, hours before 0115 was applied. That is caus… | `public.percentile_minutes_floor`, `public.refresh_all_caches`, `public.refresh_percentile_floors`, `public.percentile_floor_cache` |
| [0121_fpl_replacement_candidates.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0121_fpl_replacement_candidates.sql) | get_fpl_replacement_candidates: who could replace this player. The read behind the replacement-suggestions table (frontend/FPL_REPLACEMENT_SUGGESTIONS_PLAN.md). Given a position and a price ceiling, return every player in the game who fits, with every number FPL publishes about him and two per-gameweek series for the trend lines… | `public.get_fpl_replacement_candidates` |
| [0121_split_cache_refresh.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0121_split_cache_refresh.sql) | Split the cache refresh so each step gets its own statement timeout. 0120 cached the percentile floor and cut the per-row aggregate out of mv_player_radar's WHERE clause — 24,670 buffer hits down to 2,991, 148ms to 25ms. That was necessary and not sufficient: refresh_all_caches() still takes 5.88s against the 8s cap on an IDLE d… | `public.refresh_all_caches`, `public.refresh_radar_caches`, `public.refresh_team_caches` |
| [0122_grade_pool_slugs_hyphenated.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0122_grade_pool_slugs_hyphenated.sql) | Flickstat Grades linked to /player/<name with spaces> and 404'd. The grade leaderboards build their links as `/player/${p.slug}`, and these two RPCs were returning `p.normalized_name` unchanged — which contains SPACES. So the homepage emitted a mix of two URL shapes, side by side: /player/bruno-fernandes <- from every other read… | ALTER/repair/view/index/policy work; see SQL |
| [0123_merge_duplicate_canonical_players.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0123_merge_duplicate_canonical_players.sql) | Seven footballers exist twice in `players`. Found while chasing missing photos: Nemanja Gudelj and Matteo Prati were reported as "TheSportsDB has no image", and TheSportsDB has one — on their OTHER canonical row. Once that was visible the pattern was unmistakable, and it is the same split every time: Transfermarkt row Understat … | ALTER/repair/view/index/policy work; see SQL |
| [0124_drop_uncorroborated_resolver_aliases.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0124_drop_uncorroborated_resolver_aliases.sql) | Two footballers are living inside other footballers, again. Barcelona's XI renders TWO Rodris. There is only one canonical Rodri; he owns two Understat ids, so every join through Understat fans out: understat 2496 Rodri Barcelona (ex-Man City) 3 apps understat 12180 Javier Rodriguez CELTA VIGO 4 apps The second is Celta's centre… | ALTER/repair/view/index/policy work; see SQL |
| [0124_fpl_replacement_candidates_paged.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0124_fpl_replacement_candidates_paged.sql) | get_fpl_replacement_candidates: ONE PAGE of who could replace this player. Replaces the whole-list version from 0121. That one answered "every candidate for this position under this price" in a single row set -- 60 to 100 rows, each carrying two full-season jsonb series -- and the table then sorted and sliced it in the browser. … | `public.get_fpl_replacement_candidates` |
| [0125_events_comp_season_type_index.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0125_events_comp_season_type_index.sql) | Index raw_whoscored_events_players on (competition_code, season_start_year, event_type). Dozens of RPCs filter this table by competition + season + event type ("every successful TakeOn in EPL 2025/26"). The existing (competition_code, season_start_year) index matches roughly HALF the table per season, so the planner rightly igno… | ALTER/repair/view/index/policy work; see SQL |
| [0126_scorers_scatter_direct_season_join.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0126_scorers_scatter_direct_season_join.sql) | get_top_scorers + get_season_player_scatter: join the raw profile tables directly on their primary key instead of through v_display_*_profiles. Output is unchanged. Verified with EXCEPT ALL in both directions against the previous definitions, for EPL and LALIGA: 0 rows differ. WHY THE VIEWS WERE SLOW HERE. v_display_ws_profiles … | `public.get_season_player_scatter`, `public.get_top_scorers` |
| [0127_team_analytics_cache_no_ttl.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0127_team_analytics_cache_no_ttl.sql) | get_team_analytics: drop the 12-hour TTL on team_analytics_cache. The cache is already invalidated EXPLICITLY whenever its inputs change: refresh_team_caches() (pipeline, every run) and scripts/backfill_partial_matches.py both TRUNCATE / delete it. The TTL added nothing on top of that except throwaway recomputes: a row older tha… | ALTER/repair/view/index/policy work; see SQL |
| [0128_get_team_badges.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0128_get_team_badges.sql) | get_team_badges(): every club with its badge AND the names each provider calls it, for resolving opponent names in the player-page charts. Two bugs led here: 1. getTeamsForBadges() read get_league_standings() with no argument, which defaults to EPL. La Liga player pages therefore looked badges up in a list of 20 Premier League c… | `public.get_team_badges` |
| [0129_fpl_compare_lookups.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0129_fpl_compare_lookups.sql) | Three small lookups for the FPL band on /compare/[slugA]/[slugB]. The band renders only when BOTH players are Fantasy Premier League players, and then reads the rich row through get_fpl_replacement_candidates' p_element_ids filter -- the same door fetchBaseline already uses for the dossier. Nothing here duplicates that thirty-co… | `public.get_fpl_current_event`, `public.get_fpl_elements_by_lens_ids`, `public.get_fpl_team_bridge` |
| [0130_fpl_player_gw_history.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0130_fpl_player_gw_history.sql) | Per-gameweek history for the FPL compare band's form block. raw_fpl_element_history is ingested weekly by backend/scrapers/fpl_history.py and, until this function, READ BY NOBODY: 2,549 rows across 659 players, and not one of the get_fpl_* RPCs (0109, 0110, 0117-0119, 0121, 0124) touches it. It is the largest unused asset in the… | `public.get_fpl_player_gw_history` |
| [0131_anon_statement_timeout_8s.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0131_anon_statement_timeout_8s.sql) | 0131: give `anon` the same 8s statement budget `authenticated` already has. Every page read on the site runs as `anon`, including the reads a production build makes while prerendering. A full prerender fans out far more parallel requests than the instance can answer at once, so requests queue, and queued time counts toward state… | ALTER/repair/view/index/policy work; see SQL |
| [0132_materialize_player_scope_cte.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0132_materialize_player_scope_cte.sql) | 0132: stop re-running player_default_scope() once per output row. Eleven player RPCs resolve their competition/season through a `scope` CTE built from a LATERAL player_default_scope(). Postgres cannot see into that function, so it inlines the CTE and the planner lands on a Nested Loop that calls the function AGAIN FOR EVERY ROW … | ALTER/repair/view/index/policy work; see SQL |
| [0133_fpl_defcon_and_past_seasons.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0133_fpl_defcon_and_past_seasons.sql) | Two reads for the FPL panel on /player/[slug]. See frontend/FPL_PROFILE_PANEL_PLAN.md. 1. get_fpl_player_defcon -- how often he cleared the defensive contribution threshold and took the 2 points for it 2. get_fpl_player_past_seasons -- his FPL season totals before this one Both key on fpl_code (the stable Opta id), NEVER fpl_ele… | `public.get_fpl_player_defcon`, `public.get_fpl_player_past_seasons` |
| [0133_pass_receiver_column.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0133_pass_receiver_column.sql) | 0133: record who received each pass. WhoScored stores the passer, where the pass started and where it ended, and nothing about who got it. The receiver has to be inferred from the next on-ball event, which needs a window over the whole match in event order. That window runs ONCE, in the scraper, in memory, before the upsert (`an… | ALTER/repair/view/index/policy work; see SQL |
| [0134_get_player_passes_receiver.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0134_get_player_passes_receiver.sql) | 0134: return the pass receiver from get_player_passes. The receiver is already on the row (migration 0133, written at ingest), so this adds two columns and two lookup joins, and NO new work per pass. The frontend groups the result client-side for its receiver panel rather than calling a second endpoint, so the whole feature cost… | `public.get_player_passes` |
| [0135_search_recents.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0135_search_recents.sql) | Search — recent searches for signed-in users. The desktop search palette (frontend/components/search/search-modal.tsx) keeps a short "Recent" list. Signed-out visitors keep it in localStorage; signed-in users keep it HERE ONLY, so it follows them across devices and browsers. The modal never writes a signed-in user's picks to loc… | `public.trim_search_recents`, `public.search_recents` |
| [0135_team_fixture_details.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0135_team_fixture_details.sql) | 0135: one query for everything the fixtures list expands to show. The redesigned Fixtures tab lets you tap a played match and see its goalscorers plus possession, shots and xG. Those three already exist as PER-MATCH functions (get_match_key_events, get_match_team_stats), but a season is up to 38 rows: calling them per tap is a h… | `public.get_team_fixture_details` |
| [0136_league_position_history.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0136_league_position_history.sql) | 0136: the title race, and a position bug the old chart has been drawing. 1. THE BUG get_team_position_history computed league position as 1 + (number of OTHER teams strictly ahead, taking each one's latest cumulative row with match_date <= this match's date) A club that had not kicked off yet has no such row, so it was not count… | `public.get_league_position_history`, `public.get_team_position_history`, `public.league_table_progress` |
| [0137_team_pressing_zones.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0137_team_pressing_zones.sql) | 0137: pressing zones as a grid, with the league beside it. WHY NOT JUST USE get_team_analytics.pressing_zones That field returns EVERY defensive action as its own {x, y, event_type} object. For Barcelona seven games in that is 410 objects and 21.5 KB, which is half of the entire analytics blob that six visuals share, and it grow… | `public.get_team_pressing_zones` |
| [0138_drop_duplicate_whoscored_aliases.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0138_drop_duplicate_whoscored_aliases.sql) | 0138: remove the leftover WhoScored placeholder rows, which were doubling every statistic for six La Liga clubs. THE STORY 0101 added La Liga WhoScored aliases with INVENTED external_id keys ('real-madrid-ws', 'atletico-short-alias', ...). 0112 found that those keys match nothing, because team_external_ids.external_id for provid… | ALTER/repair/view/index/policy work; see SQL |
| [0139_team_goal_timeline.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0139_team_goal_timeline.sql) | 0139: every goal in a club's season, with its minute and who scored it. WHY A NEW FUNCTION get_team_analytics.goal_timing returns seven band totals and nothing else. The redesigned card draws each goal individually on a 0 to 90+ timeline and lists the goals in whichever band you tap: minute, scorer, opponent, and a way through t… | `public.get_team_goal_timeline` |
| [0140_team_chance_creation.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0140_team_chance_creation.sql) | 0140: every chance this club created, with where it came from and what became of it. WHAT THE OLD FIELD GAVE US get_team_analytics.chance_creation returns {x, y, event_type} per key pass and nothing else. The event_type is a distinction without a difference: is_key_pass and is_shot_assist are set on exactly the same rows (1325 a… | `public.get_team_chance_creation` |
| [0141_league_pressing_board.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0141_league_pressing_board.sql) | 0141: PPDA for clubs, beside press height. WHY BOTH, AND NOT JUST THE ONE WE ALREADY HAD The club pages have only ever had press height: the mean x of a team's successful defensive actions. It answers WHERE a side defends. It says nothing about how hard they go once they are there. PPDA is the other half: opponent passes in thei… | `public.get_league_pressing_board` |
| [0142_foul_board_and_ppda_fix.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0142_foul_board_and_ppda_fix.sql) | 0142: fouls committed, and the PPDA correction that came with finding out what a Foul row actually is. EVERY FOUL IS IN THE TABLE TWICE WhoScored writes two rows for one foul: one for the player who committed it and one for the player who was fouled, each filed under their own team and each with x in their own team's frame. LaLi… | `public.get_league_foul_board`, `public.get_league_pressing_board` |
| [0143_lock_down_public_key.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0143_lock_down_public_key.sql) | 0143: shrink what the public (anon) key can do. WHY Until this release the Supabase URL and anon key shipped in the site's JavaScript, and the anon role could SELECT every table in public: the 310 MB club event table, 97 MB of raw webhook payloads, every FPL history table. Anyone who opened the developer tools could pull all of … | ALTER/repair/view/index/policy work; see SQL |
| [0144_gameweek_leaders_true_gameweek.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0144_gameweek_leaders_true_gameweek.sql) | Make "This Week's Top Performers" cover one gameweek, not eight days. The five get_gameweek_top_* leaders windowed on match_date BETWEEN (latest - lookback_days) AND latest which with the default of 7 is EIGHT calendar days, inclusive at both ends. A round that finishes on a Sunday therefore also pulls in the previous round's Su… | `public.gameweek_window_start` |
| [0145_ws_events_resume_index.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0145_ws_events_resume_index.sql) | 0145: make the pipeline's "where do I resume?" lookup an index read. run_pipeline.get_ws_events_cutoff() asks for the most recently scraped event that has a player. With no index on scraped_at, Postgres scanned and sorted the whole event table (~760k rows, 180 MB) to return one row. On 2026-10-18 that took 9.1 s against PostgRES… | ALTER/repair/view/index/policy work; see SQL |
| [0146_key_events_own_goal_detection.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0146_key_events_own_goal_detection.sql) | 0146: stop the match timeline inventing own goals. THE BUG get_match_key_events did not read an own-goal flag from anywhere. It GUESSED: any WhoScored goal with no Understat goal in the SAME MINUTE for the same side was declared an own goal and moved to the other team. The two providers count minutes differently. WhoScored store… | `public.get_match_key_events` |
| [0147_fixtures_return_team_ids.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0147_fixtures_return_team_ids.sql) | 0143: return each side's lens_team_id from get_upcoming_fixtures and get_recent_results, so callers can join on identity instead of on name. SYMPTOM The "Coming up" fixture cards on the league home page showed no last-5 form dots for Brighton, Coventry and Ipswich, while every other club in the next five fixtures had them. CAUSE… | `public.get_recent_results`, `public.get_upcoming_fixtures` |
| [0148_unmapped_player_names.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0148_unmapped_player_names.sql) | 0148: show WhoScored's name for a player we have not linked yet, not "Unknown". SYMPTOM Bournemouth 2-0 Sunderland (2026-10-18): "Habib Diarra on, Unknown off" at 58'. The player was Tymur Tutierov (WhoScored 538450). CAUSE Match functions name a player through the canonical layer: player_external_ids -> players. Transfermarkt i… | `public.ws_player_display_name` |
| [0149_key_events_staff_cards.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0149_key_events_staff_cards.sql) | 0149: a booking for the bench reads "Coaching staff", not "Unknown". After 0148 named every unlinked player, 72 "Unknown" entries were still left in match timelines (EPL 2025/26: 50, EPL 2026/27: 7, LaLiga 2026/27: 15). Every one is a Card event with NO player id: WhoScored records cards shown to managers and coaching staff, who… | ALTER/repair/view/index/policy work; see SQL |
| [0150_fpl_season_key.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0150_fpl_season_key.sql) | FPL: a season key on the three raw tables whose ids FPL reuses every season. Prerequisite for the manager-gameweek dataset (backend/FPL_MANAGER_DATASET_ DESIGN.md, decision D11; backend/FPL_MANAGER_DATASET_DB_DESIGN.md, DB8). THE SAME MISTAKE 0106 AVOIDED FOR PLAYERS, ONE LEVEL UP. 0106 keyed players on `code` because FPL renumb… | `public.fpl_current_season`, `public.get_fpl_current_event`, `public.get_fpl_fixture_ticker`, `public.get_fpl_player_defcon`, `public.get_fpl_player_gw_history`, `public.get_fpl_replacement_candidates` |
| [0150_service_role_statement_timeout.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0150_service_role_statement_timeout.sql) | 0150: give the backend's service_role its own statement timeout. service_role had no timeout of its own, so requests through PostgREST inherited the 8 s set on the authenticator connection role. The pipeline's database cache refresh ran into it: mv_player_radar alone took 8.68 s on a quiet database on 2026-11-04. It counts every… | ALTER/repair/view/index/policy work; see SQL |
| [0151_fpl_manager_dataset.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0151_fpl_manager_dataset.sql) | FPL manager-gameweek dataset: what managers did each gameweek, and who we track. WHAT is stored and why is decided in backend/FPL_MANAGER_DATASET_DESIGN.md (D1-D17). HOW it sits in Postgres -- with the measurements behind each choice -- is backend/FPL_MANAGER_DATASET_DB_DESIGN.md (DB1-DB13). This file implements the latter; the … | `public.fpl_expected_managers`, `public.fpl_reconcile_linked_memberships`, `public.fpl_ingest_failures`, `public.fpl_ingest_runs`, `public.fpl_manager_gameweeks`, `public.fpl_manager_league_standings`, `public.fpl_manager_memberships`, `public.fpl_manager_past_seasons`, `public.fpl_manager_seasons`, `public.fpl_manager_transfers`, `public.fpl_player_deadline` |
| [0152_fpl_manager_dataset_lock_down.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0152_fpl_manager_dataset_lock_down.sql) | The 0151 manager tables: no reads with the public key, matching 0143. 0143 revoked SELECT from anon and authenticated on every bulk and raw table, FPL history included, so that a leaked anon key opens as little as possible. It also changed the default privileges so new tables stop granting WRITES, but deliberately left the defau… | ALTER/repair/view/index/policy work; see SQL |
| [0153_profiles_pwa_installed.sql](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/supabase/migrations/0153_profiles_pwa_installed.sql) | Profiles — record whether the user has installed the PWA. Lives on profiles because that is the one row-per-user table (it extends auth.users), the same reasoning as fpl_manager_id in 0106. not null default false: every existing row backfills to false in the same statement, and readers never have to treat null as a third state. … | ALTER/repair/view/index/policy work; see SQL |
| [0154_fpl_suggest_inputs.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0154_fpl_suggest_inputs.sql) | *Added after #245.* Adds the four "Suggested in" inputs (net transfers, form, last-3 points, next-3 fixtures) to get_fpl_replacement_candidates. (#248) | `public.get_fpl_replacement_candidates` |
| [0155_bsd_league_raw.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0155_bsd_league_raw.sql) | *Added after #245.* Raw tables for BSD league shots, the Understat fallback. Service-role only. (#249) | `public.raw_bsd_league_matches`, `public.raw_bsd_league_players`, `public.raw_bsd_league_shots` |
| [0156_club_shots_view.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0156_club_shots_view.sql) | *Added after #245.* club_shots: one read surface for Understat and BSD shots; BSD only while a match has no Understat shots. (#249) | `public.club_shots`, `public.club_match_dates`, `public.get_matches_missing_shots` |
| [0157_repoint_shot_readers.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0157_repoint_shot_readers.sql) | *Added after #245.* Points 19 shot readers at club_shots; adds get_match_xg_totals and get_shots_by_lens_player_ids. (#249) | 19 functions incl. `public.get_match_shots`, `public.get_player_shots`, `public.get_match_xg_totals` |
| [0158_own_goals_are_not_shots.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0158_own_goals_are_not_shots.sql) | *Added after #245.* An own goal is not a shot anywhere shots are counted. (#249) | ALTER/repair work; see SQL |
| [0159_player_season_totals.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0159_player_season_totals.sql) | *Added after #245.* mv_player_season_totals: 2026/27 rebuilt from WhoScored + club_shots; earlier seasons stay Understat. Recreates the radars. (#250 via #253) | `public.mv_player_season_totals`, `public.refresh_player_season_totals`, `public.mv_player_radar`, `public.mv_player_role_radar`, `public.v_display_us_profiles` |
| [0160_club_shots_understat_dedupe.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0160_club_shots_understat_dedupe.sql) | *Added after #245.* club_shots shows each Understat shot once (Villarreal v Deportivo: 49 rows for 26 shots). (#250 via #253) | `public.club_shots` |
| [0161_floors_refresh_season_totals.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0161_floors_refresh_season_totals.sql) | *Added after #245.* refresh_percentile_floors() refreshes season totals first; cache refreshes removed from the public key. (#250 via #253) | `public.refresh_percentile_floors` |
| [0162_match_header.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0162_match_header.sql) | *Added after #245.* Everything the redesigned match header shows, in one call. (#254) | `public.get_match_header` |
| [0163_key_events_period_photo.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0163_key_events_period_photo.sql) | *Added after #245.* get_match_key_events returns half, photo and penalty flag. (#254) | `public.get_match_key_events` |
| [0164_match_lineups.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0164_match_lineups.sql) | *Added after #245.* get_match_lineups for the Lineups card, joined by WhoScored id. (#254) | `public.get_match_lineups` |
| [0165_club_match_flanks.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0165_club_match_flanks.sql) | *Added after #245.* How They Attacked: the corrected flank method; replaces get_match_flank_stats for club matches. (#254) | `public.club_match_flanks`, `public.compute_match_flanks`, `public.get_match_attack_routes`, `public.refresh_club_match_flanks` |
| [0166_club_match_zones.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0166_club_match_zones.sql) | *Added after #245.* Zone Dominance: nine zones by half and game state, keepers excluded. (#254) | `public.club_match_zones`, `public.compute_match_zones`, `public.get_match_zone_control`, `public.refresh_club_match_zones` |
| [0167_player_season_actions.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0167_player_season_actions.sql) | *Added after #245.* Season action counts (shots, progressive passes/carries, tackles + interceptions) for the home Season Player Comparison. (#254) | `public.club_player_season_actions`, `public.get_season_player_scatter`, `public.refresh_club_player_season_actions` |
| [0168_get_goalkeeper_shots_faced.sql](https://github.com/ARNAV2684/Flickstat/blob/b7efd5f48084d85b7e8cb693d24c352dd789103e/supabase/migrations/0168_get_goalkeeper_shots_faced.sql) | *Added after #245.* Every on-target shot a keeper faced, for the Save Map. Added as 0162 in #253, renamed by #257. | `public.get_goalkeeper_shots_faced` |

## Appendix F — Backend Python module catalog

All parsed Python modules, including shared configuration, providers, services, resolvers, repair scripts, tournament tooling, and tests. The purpose is extracted from module docstrings and bounded to avoid treating old comments as current operational proof.

| Module | Documented responsibility | Defined functions/classes |
|---|---|---|
| [backend/config/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/config/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/config/settings.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/config/settings.py) | Lens Data Platform — Centralized Configuration All constants, URLs, and tunable parameters live here. Scrapers/resolver/enrichment import from this single source. | `_env_bool`, `competition`, `tm_competition_url`, `ws_competition_url`, `ws_tournament_url`, `competition_for_soccerdata`, `us_league_url` |
| [backend/db/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/db/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/db/client.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/db/client.py) | Lens Data Platform — Supabase Client Single reusable Supabase client instance. Every module imports from here instead of creating its own. | Package marker / module configuration |
| [backend/enrichment/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/enrichment/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/enrichment/thesportsdb.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/enrichment/thesportsdb.py) | Lens Data Platform — Script 5: TheSportsDB Enrichment Fetches team crests/colours, player photos, and cartoon images from TheSportsDB premium API. Uploads images to Supabase Storage, updates | `paginated_load`, `load_already_mapped`, `tsdb_search_team`, `tsdb_search_player`, `tsdb_lookup_squad`, `tsdb_lookup_player`, `download_image`, `upload_to_storage`, `_team_name_variants`, `_team_name_matches`, `_strict_team_match`, `enrich_teams`, `_strip_particles`, `_is_mononym`, `_get_full_names`, `_fuzzy_dob_match`, `_team_matches`, `_is_retired`, `build_player_team_lookup`, `_nationality_matches`, `_match_player`, `_retired_crossover`, `enrich_players`, `enrich_cartoons`, `retry_missing_photos`, `show_stats`, `_roster_surname_prefix`, `_roster_name_unique`, `_roster_surname_dob`, `enrich_players_by_roster`, `_ok`, `_find_active` |
| [backend/enrichment/thesportsdb_ucl.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/enrichment/thesportsdb_ucl.py) | Lens Data Platform — TheSportsDB Enrichment for UCL 2025/26 Asymmetric, season-archival enrichment for the three non-PL UCL clubs (Bayern Munich, Paris Saint-Germain, Atlético Madrid) and | `ensure_bucket`, `load_teams_to_enrich`, `load_players_to_enrich`, `_country_hint_for`, `_match_team`, `enrich_teams`, `_match_player`, `enrich_players`, `main` |
| [backend/fantasy/api/client.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/api/client.py) | Fantasy Premier League — HTTP Client The one place the fantasy package talks to the network. Services call `get_json(url)`; they never import `requests` themselves. | `FplApiError`, `get_json` |
| [backend/fantasy/api/endpoints.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/api/endpoints.py) | Fantasy Premier League — Endpoints Every FPL URL the backend knows about, and nothing else. No HTTP, no parsing, no logic — one function per endpoint, each returning a URL string. | `_url`, `bootstrap_url`, `fixtures_url`, `player_summary_url`, `live_gameweek_url`, `manager_url`, `manager_history_url`, `manager_transfers_url`, `manager_picks_url`, `classic_league_standings_url` |
| [backend/fantasy/services/bootstrap.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/bootstrap.py) | Fantasy service — Bootstrap `bootstrap-static/`: the reference data every other service resolves against. Players ("elements"), clubs, gameweeks ("events"), positions and game settings | `get_bootstrap`, `get_players`, `get_teams`, `get_gameweeks`, `get_current_gameweek` |
| [backend/fantasy/services/fixtures.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/fixtures.py) | Fantasy service — Fixtures The fixture list, with FPL's own difficulty ratings attached. What "an easy run of games" means comes from here. | `get_fixtures`, `get_upcoming_fixtures`, `get_team_fixtures` |
| [backend/fantasy/services/leagues.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/leagues.py) | Fantasy service — Leagues Classic league standings — the mini-league a manager is actually trying to win. Standings are paged at 50 managers, and `get_all_classic_league_standings` | `get_classic_league_standings`, `get_all_classic_league_standings` |
| [backend/fantasy/services/live.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/live.py) | Fantasy service — Live Per-player stats and points for a gameweek in progress. The payload is one entry per element for the WHOLE game (~700 rows), not per | `get_live_gameweek`, `get_live_elements` |
| [backend/fantasy/services/manager.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/manager.py) | Fantasy service — Manager Everything keyed on a manager id: the profile, the season history, the transfers. FPL calls a manager an "entry"; that word stays in the URLs | `get_manager`, `get_manager_history`, `get_manager_transfers` |
| [backend/fantasy/services/master.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/master.py) | Fantasy — Master Service The single import surface for the fantasy flow. Every service function in use is imported here and re-exported, so callers write: | Package marker / module configuration |
| [backend/fantasy/services/picks.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/picks.py) | Fantasy service — Picks The squad a manager actually fielded in a gameweek: 15 players, captain and vice, bench order, and the chip (if any) that was active. | `get_picks`, `get_picked_element_ids`, `get_captain_id` |
| [backend/fantasy/services/player.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/fantasy/services/player.py) | Fantasy service — Player One player's detail: every fixture they have played this season, their past seasons, and their upcoming fixtures with difficulty. | `get_player_summary`, `get_player_history`, `get_player_fixtures` |
| [backend/resolver/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/resolver/cleanup_ws_dupes.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/cleanup_ws_dupes.py) | Cleanup script: Fix WS duplicate canonical entries caused by full_name_ws bug. The bug: Phase 4b used `full_name_ws` (long formal name like "Bruno Miguel Borges Fernandes") instead of `name_ws` ("Bruno Fernandes") for matching. This caused ~24 player… | `run` |
| [backend/resolver/manual_merges.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/manual_merges.py) | Manual merges for nickname players that no algorithm can match. Each entry: (ws_full_name, dob, tm_canonical_name, dob) — matched by DOB confirmation. | `find_player_by_name_dob`, `run` |
| [backend/resolver/match_resolver.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/match_resolver.py) | Lens Data Platform — Match Resolver Resolves match identity across WhoScored and Understat, populating: - matches (canonical) | `_competition_by_name`, `_season_by_competition_year`, `competition_season_ids`, `normalize_team`, `lens_match_id_for`, `paginated_load`, `load_existing_match_externals`, `resolve_matches`, `show_stats` |
| [backend/resolver/resolver_fpl.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/resolver_fpl.py) | Lens Data Platform — FPL Identity Resolver Bridges raw_fpl_* onto the canonical layer: player_external_ids(provider='fpl', external_id=<FPL code>) | `_read_all`, `_existing_mappings`, `_wrong_pairing`, `_dob_surname_prefix_match`, `resolve_teams`, `resolve_players`, `resolve_fixtures`, `dob_audit`, `run`, `main` |
| [backend/resolver/resolver_players.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/resolver_players.py) | Lens Data Platform — Script 4: Entity Resolver Reads all raw tables, resolves player identity, and populates: - players (canonical) | `tm_club_to_team`, `_tm_team_lookup`, `normalize_team`, `get_us_primary_team`, `load_all_tm`, `load_all_ws`, `load_ws_lineup_only_players`, `load_all_us`, `load_existing_mappings`, `load_canonical_players`, `load_aliases`, `load_external_id_to_player`, `insert_canonical_player`, `insert_external_id`, `load_tm_team_names`, `_tm_club_to_lens_team`, `set_current_team`, `set_current_team_by_tm`, `update_external_team`, `_is_dob_corroborated`, `insert_alias`, `find_match`, `phase_4a`, `phase_4b`, `phase_4c`, `run`, `stats`, `_position` |
| [backend/resolver/team_resolver.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/resolver/team_resolver.py) | Lens Data Platform — Team Resolver (Dynamic) Discovers teams from raw provider data and resolves cross-provider identity. No hardcoded team lists — reads from raw tables dynamically. | `normalize_team`, `paginated_load`, `load_existing`, `extract_ws_team_names`, `extract_us_team_names`, `find_team_match`, `create_team`, `_season_lookup`, `_competition_lookup`, `record_participation`, `create_mapping`, `resolve_teams`, `reset_tables`, `show_stats` |
| [backend/scrapers/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/scrapers/bsd.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/bsd.py) | Lens Data Platform — BSD Scraper (UCL 2025/26 archival) Target:  Final 4 clubs in Champions League 25/26 knockout — Arsenal, Bayern Munich, PSG, Atlético Madrid — | `BSDError`, `_headers`, `_get`, `_paginate`, `discover_team_ids`, `fetch_team`, `upsert_team`, `run_phase_teams`, `fetch_squad`, `upsert_player`, `run_phase_squads`, `fetch_ucl_events`, `upsert_match`, `run_phase_events`, `_shot_row`, `upsert_shots`, `_extract_assist_player_id`, `_incident_row`, `upsert_incidents`, `_lineup_rows`, `upsert_lineups`, `backfill_player_api_ids`, `upsert_player_stats`, `_safe_get`, `process_event_details`, `run_phase_event_details`, `main`, `_fmt` |
| [backend/scrapers/fpl.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/fpl.py) | Lens Data Platform — Fantasy Premier League Scraper Daily ingest of the official FPL JSON API into the raw_fpl_* tables. The lightest scraper in this repo: no Playwright, no seleniumbase, no | `fetch`, `_num`, `_ts`, `_season_start_year`, `_chunked_upsert`, `_read_all`, `_element_row`, `_team_row`, `_event_row`, `_element_type_row`, `_chip_row`, `_phase_row`, `_player_daily_row`, `_game_daily_row`, `_fixture_row`, `diff_changes`, `run`, `main` |
| [backend/scrapers/fpl_history.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/fpl_history.py) | Lens Data Platform — FPL Per-Gameweek History Sweeps element-summary/{id}/ for every player into: raw_fpl_element_history        one row per player per FIXTURE | `_fetch`, `_num`, `_chunked_upsert`, `_read_all`, `_current_season`, `_history_row`, `_past_row`, `run`, `main` |
| [backend/scrapers/transfermarkt.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/transfermarkt.py) | Lens Data Platform — Script 1: Transfermarkt Scraper Target:  Squad + player identity for any competition in the registry Output:  raw_transfermarkt_players + raw_transfermarkt_teams | `extract_club_id_from_url`, `club_squad_url`, `accept_consent`, `discover_clubs`, `_norm_club_name`, `verify_discovery`, `get_squad_players`, `enrich_from_profile`, `store_teams`, `store_players`, `existing_player_ids`, `main`, `probe_title` |
| [backend/scrapers/understat.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/understat.py) | Lens Data Platform — Script 3: Understat Scraper Target:  Premier League player profiles + shot data (2025/26 season) Output:  raw_understat_player_profiles + raw_understat_shots_players | `scrape_player_profiles`, `discover_and_store_matches`, `get_already_scraped_matches`, `fetch_shots_for_match`, `parse_shots`, `upsert_shots`, `_safe_int`, `_safe_float`, `new_browser_and_page`, `safe_close`, `main` |
| [backend/scrapers/understat_stats_update.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/understat_stats_update.py) | Lens Data Platform — Understat Stats Update (League JSON Endpoint) DAILY UPDATE SCRAPER — Fast alternative to understat.py Phase 1 Instead of launching a full Playwright session (~15-20 min), this script | `fetch_league_player_stats`, `_safe_int`, `_safe_float`, `parse_player_rows`, `upsert_player_stats`, `run_async`, `main` |
| [backend/scrapers/whoscored_events.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/whoscored_events.py) | Lens Data Platform — Script 2b: WhoScored Match Events Scraper Target:  Premier League match events (2025/26 season) Output:  raw_whoscored_events_players table ONLY | `ScrapeConfig`, `configure`, `cfg`, `_clean`, `_safe_float`, `_safe_int`, `load_schedule`, `ws_payload_path`, `drop_stale_payload`, `fetch_ws_score`, `insert_match`, `matches_with_score`, `get_existing_matches`, `process_match`, `annotate_pass_receivers`, `key_pass_receiver_accuracy`, `main`, `_idx`, `_idx` |
| [backend/scrapers/whoscored_lineups.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/whoscored_lineups.py) | Lens Data Platform — WhoScored Lineup & Formation Scraper Target:  Premier League match lineups + formations (2025/26 season) Output:  raw_whoscored_lineups table | `configure`, `cfg`, `get_ws`, `normalize_formation`, `_safe_str`, `_safe_int`, `load_played_matches`, `get_existing_lineup_matches`, `_has_starters`, `read_match_json`, `extract_lineups`, `process_match`, `main` |
| [backend/scrapers/whoscored_profiles.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/whoscored_profiles.py) | Lens Data Platform — Script 2a: WhoScored Player Profiles Scraper Target:  Premier League player profiles Output:  raw_whoscored_player_profiles table ONLY | `_teams`, `teams_for`, `scrape_team_squad`, `extract_profile_data`, `BrowserGone`, `_browser_alive`, `_uc_get`, `_try_solve_cf`, `_wait_past_cloudflare`, `_is_blocked`, `_dismiss_consent`, `_extract_bio`, `_extract_js_data`, `_parse_js_player_object`, `store_profiles`, `_safe_int`, `_safe_float`, `_get_already_scraped`, `main`, `_warn_on_empty_squads` |
| [backend/scrapers/whoscored_stats_update.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scrapers/whoscored_stats_update.py) | Lens Data Platform — WhoScored Stats Update (League Stats Page) DAILY UPDATE SCRAPER — Fast alternative to whoscored_profiles.py Instead of visiting 521 individual player pages (70 min), this script | `_detect_stage_id`, `_build_api_url`, `_fetch_all_pages`, `_parse_summary_rows`, `_upsert_players`, `main` |
| [backend/scripts/backfill_kickoff_times.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scripts/backfill_kickoff_times.py) | Put a kickoff time on matches that were scraped before kickoff_utc existed. WHY THIS IS NOT JUST "RE-RUN STEP 3" Step 3's resume guard treats a match with events and a score as done and never | `backfill`, `main` |
| [backend/scripts/backfill_partial_matches.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scripts/backfill_partial_matches.py) | One-off backfill: re-scrape WhoScored events for matches that were captured mid-game (partial event feeds). Background | `delete_partial_events`, `delete_team_analytics_cache`, `rescrape`, `refresh_caches`, `print_verification_snippet`, `main` |
| [backend/scripts/repair_tm_team_labels.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scripts/repair_tm_team_labels.py) | One-off repair — player_external_ids.provider_team_name (Transfermarkt) Cleans up after the 2026-08-22 fabricated-transfer incident. WHAT HAPPENED | `paginate`, `current_club_list`, `run` |
| [backend/scripts/run_fpl_pipeline.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scripts/run_fpl_pipeline.py) | Lens Data Platform — FPL Daily Pipeline 1. scrapers.fpl            bootstrap-static + fixtures -> raw_fpl_* 2. resolver.resolver_fpl   FPL ids -> canonical players/teams + DOB audit | `revalidate_frontend`, `main` |
| [backend/scripts/run_pipeline.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/scripts/run_pipeline.py) | Lens Data Platform — Master Pipeline Runner Runs all scrapers, resolvers, and enrichment in the correct dependency order. FULL PIPELINE ORDER: | `competition_name_for`, `_banner`, `_success`, `_check_dependencies`, `_latest_date`, `_with_lookback`, `get_ws_events_cutoff`, `get_us_shots_cutoff`, `get_latest_match_date`, `run_step_1`, `run_step_2`, `run_step_3`, `run_step_4`, `run_step_5`, `run_step_6`, `run_step_7`, `run_step_8`, `run_step_9`, `run_step_10`, `daily_ws_stats`, `daily_ws_events`, `daily_us_stats`, `daily_us_shots`, `daily_player_resolver`, `daily_match_resolver`, `daily_ws_lineups`, `show_stats`, `run_pipeline`, `run_daily`, `_refresh_db_caches`, `_revalidate_frontend`, `main` |
| [backend/tests/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/tests/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/tests/test_helpers.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/tests/test_helpers.py) | Tests for utils.helpers | `test_normalize_name_accents`, `test_normalize_name_punctuation`, `test_normalize_name_empty`, `test_split_name_normal`, `test_split_name_single`, `test_split_name_multi`, `test_split_name_empty`, `test_parse_dob_age`, `test_parse_dob_age_empty`, `test_parse_market_value` |
| [backend/tests/test_pipeline_resilience.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/tests/test_pipeline_resilience.py) | Tests for two failures in the 2026-10-18 Premier League daily run. * Step 3 died because understat.com did not answer one page load within 30 seconds, and there was no second attempt (utils/page_retry.py). | `FlakyPage`, `run`, `test_a_single_timeout_no_longer_fails_the_step`, `test_each_attempt_gets_the_longer_timeout`, `test_a_page_that_is_really_down_still_fails_loudly`, `RecordingQuery`, `RecordingClient`, `test_cutoff_is_filtered_by_league_and_season`, `test_cutoff_still_winds_back_by_the_lookback`, `daily_run`, `test_understat_outage_still_reaches_the_resolver_and_the_site`, `test_understat_outage_still_ends_the_run_red`, `test_a_whoscored_failure_still_stops_the_run`, `test_a_clean_run_does_not_exit`, `__init__`, `goto`, `__init__`, `__getattr__`, `execute`, `__init__`, `table`, `sync_step`, `async_step`, `go`, `call`, `step`, `step`, `step` |
| [backend/tests/test_resolver.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/tests/test_resolver.py) | Tests for resolver/resolver.py — Entity Resolution Logic Tests the matching pipeline that resolves players across Transfermarkt, WhoScored, and Understat into canonical entries. | `test_hyphen_double_barrel_surname`, `test_hyphen_double_barrel_first_name`, `test_hyphen_east_asian_name`, `test_hyphen_cross_provider_match`, `test_scandinavian_o_stroke`, `test_german_sharp_s`, `test_german_sharp_s_cross_provider`, `test_turkish_dotless_i`, `test_turkish_dotless_i_cross_provider`, `test_apostrophe_names`, `test_standard_accents`, `test_mononym_normalize`, `test_mononym_split`, `test_mononym_collision_gabriel`, `test_mononym_savinho_vs_savio`, `test_extra_surname_mismatch`, `test_extra_surname_below_fuzzy_threshold`, `test_different_first_name`, `test_partial_name_mismatch`, `test_longer_us_first_name`, `test_particle_names_normalize`, `test_particle_name_split`, `test_particle_name_cross_provider`, `test_three_word_names`, `test_fuzzy_valid_same_person`, `test_fuzzy_reject_different_people`, `test_team_names_consistent`, `test_team_names_mismatch_expected`, `test_alias_needed_when_names_differ`, `test_alias_not_needed_when_names_match`, `test_idempotency_skip_logic` |
| [backend/tests/test_resolver_name_matching.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/tests/test_resolver_name_matching.py) | Tests for find_match() — the identity matcher in resolver/resolver_players.py These are regression tests for real wrong matches found in production, plus the legitimate matches that must keep working so a fix for one does not | `canonical`, `test_risco_is_not_isco`, `test_javier_rodriguez_is_not_rodri`, `test_accented_javier_rodriguez_is_not_rodri`, `test_substring_inside_a_single_token_is_not_a_match`, `test_single_shared_token_needs_a_birthdate`, `test_single_shared_token_is_accepted_with_a_matching_birthdate`, `test_extra_surname_still_matches`, `test_full_legal_name_still_matches`, `test_exact_name_still_matches`, `test_exact_name_plus_dob_still_matches`, `test_alias_still_matches`, `test_unrelated_name_still_does_not_match` |
| [backend/tests/test_resume_cutoffs.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/tests/test_resume_cutoffs.py) | Tests for the scraper resume machinery — the two mechanisms that decide whether a match ever gets fetched again. Both are regression tests for real data loss: | `test_cutoff_winds_back_by_the_lookback`, `test_the_actual_stranded_matches_come_back_into_range`, `test_lookback_is_at_least_a_week`, `test_no_cutoff_stays_no_cutoff`, `test_an_unparseable_date_is_passed_through_untouched`, `test_drop_stale_payload_deletes_the_file`, `test_drop_stale_payload_is_fine_when_there_is_no_file`, `test_drop_stale_payload_survives_an_unremovable_file`, `test_every_rejection_path_drops_the_payload`, `Undeletable`, `exists`, `unlink` |
| [backend/utils/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/utils/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/utils/helpers.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/utils/helpers.py) | Lens Data Platform — Shared Helpers Reusable utility functions used across scrapers, resolver, and enrichment. | `normalize_name`, `split_name`, `parse_dob_age`, `parse_market_value`, `safe_text`, `parse_tm_date` |
| [backend/utils/logger.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/utils/logger.py) | Lens Data Platform — Logger Centralized logging setup. All modules use: from utils.logger import get_logger | `get_logger` |
| [backend/utils/page_retry.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/utils/page_retry.py) | Lens Data Platform — Page load with retries One flaky page load should not fail a whole pipeline run. On 2026-10-18 the Premier League daily run died in Step 3 because | `goto_with_retry` |
| [backend/wc/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/enrichment/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/enrichment/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/enrichment/legend_trophies.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/enrichment/legend_trophies.py) | WC 2026 — Legend trophy cabinet (Transfermarkt truth + TheSportsDB images) A tribute trophy cabinet for the 48 is_legend players, built so the COUNTS are 100% correct. | `_a`, `_fold`, `_norm`, `_legends`, `_slug`, `scrape_erfolge`, `tsdb_image_map`, `canon`, `match_png`, `rehost`, `run`, `show_stats`, `main` |
| [backend/wc/enrichment/thesportsdb.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/enrichment/thesportsdb.py) | WC 2026 — TheSportsDB Enrichment (isolated wc_ pipeline) Adds imagery to the canonical layer (the resolver leaves it null): wc_teams.badge_url / logo_url / colour_primary / colour_secondary | `_a`, `_paginated`, `_mapped_tsdb_ids`, `_api_get`, `tsdb_search_team`, `tsdb_search_player`, `tsdb_lookup_player`, `download_image`, `upload_to_storage`, `_retry`, `_match_team`, `enrich_teams`, `_canon_nat`, `_nat_agrees`, `_strip_particle`, `_is_mononym`, `_full_names`, `_match_player`, `enrich_players`, `_enrich_one_player`, `show_stats`, `main`, `name_forms` |
| [backend/wc/exports/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/exports/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/exports/colours.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/exports/colours.py) | Match-viz colour resolution — ported from frontend/lib/utils/match-colors.ts (getMatchColours + lightenIfVisible). Kept as a faithful, minimal port (not a reimplementation) so an export's | `_parse_hex`, `_to_hex`, `_rgb_distance`, `_relative_luminance`, `lighten_if_visible`, `get_match_colours`, `lin` |
| [backend/wc/exports/heatmap_render.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/exports/heatmap_render.py) | Pixel-faithful port of Flickstat's in-app touch heatmap (frontend/components/player/touch-heatmap.tsx, paintTouches) to a static PNG at the analyst's requested 105x68m aspect ratio. | `_sx`, `_sy`, `_build_heat_lut`, `is_corner_kick`, `classify_zone`, `compute_stats`, `_adaptive_sample_params`, `_paint_heatmap_layer`, `_render_pitch_background`, `_quad_bezier`, `_white`, `_draw_dashed_line`, `_draw_pitch_markings`, `render_player_heatmap` |
| [backend/wc/exports/mplsoccer_export.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/exports/mplsoccer_export.py) | World Cup 2026 — mplsoccer-ready event export One-off export utility for an external partner (analyst) who wants raw event coordinates to render their own pass-network / heatmap visuals — masked under | `_resolve_match`, `_fetch_events`, `_player_names`, `_to_meters`, `export_match`, `main` |
| [backend/wc/exports/viz.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/exports/viz.py) | World Cup 2026 — styled pass-network (team) & touch heatmap (player) images Companion to mplsoccer_export.py's raw-coordinate CSV: renders actual PNG images at exact 105x68m pitch dimensions. | `_slug`, `_team_colours`, `_new_pitch`, `_required_clearance_m`, `_spread_labels`, `render_pass_network`, `render_player_heatmaps`, `main`, `to_m`, `find`, `union` |
| [backend/wc/resolver/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/resolver/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/resolver/knockout.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/resolver/knockout.py) | World Cup 2026 — Knockout team resolution Writes `home_team_id` / `away_team_id` onto `wc_matches` knockout rows once the inputs are known, so the knockout flow is wired in the DB exactly like the group | `_load_group_standings`, `_build_resolver`, `resolve_knockout_teams`, `is_complete`, `team_for_rank`, `winner_loser`, `resolve` |
| [backend/wc/resolver/resolver.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/resolver/resolver.py) | WC 2026 — Resolver (Step 4, isolated wc_ pipeline) Turns the RAW provider tables into the canonical layer: wc_groups → wc_teams → wc_players (+ wc_player_external_ids, wc_player_aliases) | `_now_iso`, `_market_value_to_eur`, `resolve_groups`, `resolve_teams`, `resolve_team_external_ids`, `phase_teams`, `_build_player_payload`, `_load_squad_bios`, `resolve_players_tm`, `phase_players`, `_ws_name_score`, `_ws_surname_score`, `_load_ws_profiles`, `_load_finals`, `_nat_agrees`, `resolve_players_ws`, `phase_whoscored`, `_bsd_surname`, `resolve_teams_bsd`, `resolve_players_bsd`, `phase_bsd`, `_resolve_ws_team`, `resolve_matches_whoscored`, `phase_matches`, `resolve_players_whoscored_lineups`, `phase_lineups`, `_fetch_all`, `validate`, `main`, `check` |
| [backend/wc/scrapers/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/scrapers/bsd.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/bsd.py) | World Cup 2026 — BSD Scraper Ported from `scrapers/bsd.py` (UCL build). Writes ONLY `wc_` tables: wc_raw_bsd_matches, wc_raw_bsd_shots, wc_raw_bsd_player_stats, | `BSDError`, `_headers`, `_get`, `_paginate`, `_safe_get`, `_lens_match_id`, `upsert_match`, `_shot_row`, `upsert_shots`, `upsert_player_stats`, `_lineup_rows`, `upsert_lineups`, `normalize_clock`, `upsert_live_snapshot`, `_transform_detailed_odds`, `fetch_detailed_odds`, `upsert_odds_snapshot`, `process_event_details`, `scrape_lineups`, `backfill_finished_gaps`, `sync_match_state`, `main`, `_f` |
| [backend/wc/scrapers/bsd_squads.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/bsd_squads.py) | World Cup 2026 — BSD squad harvest + resolve (proactive bsd_player_id bridge) BSD has no /squad/ for national teams, but /players/?national_team_id=X returns the full national pool with dob + nationality. This harvests all 48 pools into | `_team_map`, `fetch_pool`, `harvest`, `resolve`, `main` |
| [backend/wc/scrapers/harvest_team_ids.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/harvest_team_ids.py) | WC 2026 — ONE-TIME national-team ID harvest (Step 3) Reads the 12 group standings tables off the Transfermarkt World Cup full schedule page (gesamtspielplan) and extracts (country, group_label, slug, | `accept_consent`, `_row_team`, `harvest`, `verify`, `main` |
| [backend/wc/scrapers/transfermarkt.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/transfermarkt.py) | WC 2026 — Transfermarkt squad + profile scraper (Step 4) Target:  the 48 frozen national teams (wc/wc_teams.py → WC_TEAMS_2026) Output:  wc_raw_transfermarkt_teams + wc_raw_transfermarkt_players | `accept_consent`, `get_team_urls`, `get_squad_players`, `_extract_caps_goals`, `_extract_trophies`, `_int_in`, `_goto_with_retry`, `enrich_from_profile`, `store_teams`, `store_players`, `_get_already_scraped`, `_store_with_retry`, `store_squad_snapshot`, `main`, `_process_team_players` |
| [backend/wc/scrapers/whoscored_events.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/whoscored_events.py) | World Cup 2026 — WhoScored Match Events Scraper Ported from `scrapers/whoscored_events.py` (EPL). Writes ONLY `wc_` tables: wc_raw_whoscored_matches, wc_raw_whoscored_events_players | `_ws_client`, `_clean`, `_safe_float`, `_safe_int`, `load_schedule`, `insert_match`, `get_scraped_match_ids`, `process_match`, `main` |
| [backend/wc/scrapers/whoscored_lineups.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/whoscored_lineups.py) | World Cup 2026 — WhoScored Lineups & Formations Scraper Ported from `scrapers/whoscored_lineups.py` (EPL). Writes ONLY `wc_` tables: wc_raw_whoscored_lineups | `_find_cache_file`, `_ws_client`, `normalize_formation`, `_safe_str`, `_safe_int`, `load_played_matches`, `get_existing_lineup_match_ids`, `_read_cache`, `read_match_json`, `persist_lineups_for_game`, `extract_lineups`, `process_match`, `main` |
| [backend/wc/scrapers/whoscored_profiles.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scrapers/whoscored_profiles.py) | WC 2026 — WhoScored player-profiles scraper (Step 2a, name-search mode) Target:  the WhoScored profile of every TM player in wc_raw_transfermarkt_players Output:  wc_raw_whoscored_player_profiles (raw, pure WhoScored data) | `_ascii`, `_norm`, `_is_blocked`, `uc_get`, `get_target_players`, `_parse_search_rows`, `_rank`, `find_ws_player`, `_sig`, `_tour_key`, `_merge_profiles`, `resolve_profile`, `_extract_bio`, `_apps`, `extract_profile`, `store_profiles`, `_load_progress`, `_load_overrides`, `_save_progress`, `main`, `_search`, `_accepted`, `club_apps`, `_club_apps` |
| [backend/wc/scripts/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scripts/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/scripts/live_relay.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scripts/live_relay.py) | World Cup 2026 — BSD Live Relay (WebSocket) Long-running process that connects to BSD's live WebSocket addon and relays frames into the DB. This is NOT a webhook — BSD does not POST to us; we hold a | `_now_iso`, `load_match_map`, `discover_live_wc_events`, `discover_upcoming_wc_events`, `capture_prekickoff_lineups`, `capture_raw`, `fetch_rest_clock`, `_momentum`, `build_live_row`, `write_event_frame`, `build_odds_row`, `write_odds_frame`, `build_ball_row`, `write_ball_frame`, `persist_frame`, `refresh_clocks`, `_live_event_row`, `refresh_incidents`, `relay`, `run_watch`, `main` |
| [backend/wc/scripts/run_live_pipeline.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scripts/run_live_pipeline.py) | World Cup 2026 — Live Pipeline Runner One command that runs every WC scraper + resolver + cache refresh in dependency order. Mirrors the EPL `scripts/run_pipeline.py` pattern. | `_banner`, `_success`, `_check_dependencies`, `run_step_1`, `run_step_2`, `run_step_3`, `run_step_4`, `run_step_5`, `run_step_6`, `run_step_7`, `show_stats`, `run_pipeline`, `main` |
| [backend/wc/scripts/run_squad_update.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scripts/run_squad_update.py) | World Cup 2026 — Squad-update runner (one command for squad churn) When a squad changes (injury replacement, late call-up — e.g. Wesley out, Ederson in for Brazil), run this. It chains the full idempotent re-resolution in | `_fetch_col`, `dob_audit`, `build_steps`, `main` |
| [backend/wc/scripts/sync_bsd_matches.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/scripts/sync_bsd_matches.py) | World Cup 2026 — BSD match-id sync Maps BSD WC fixtures to canonical wc_matches by setting `bsd_event_id` (and the wc_match_external_ids(provider='bsd') bridge). This is what lets the live relay | `fetch_bsd_wc_events`, `build_team_map`, `_same_instant`, `run`, `is_group` |
| [backend/wc/seed/__init__.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/seed/__init__.py) | Package marker or supporting module; see implementation. | Package marker / module configuration |
| [backend/wc/seed/fixtures.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/seed/fixtures.py) | WC 2026 — Fixtures + standings seed (isolated wc_ pipeline) Loads the full 104-match schedule (72 group + 32 knockout) into `wc_matches` and seeds `wc_group_standings`. Sourced from Wikipedia's per-group + knockout pages, | `_read`, `_team_map`, `_group_map`, `_kickoff_utc`, `load_fixtures`, `recompute_standings`, `validate`, `main`, `chk` |
| [backend/wc/seed/historic.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/seed/historic.py) | WC 2026 — Legends + historic seed (isolated wc_ pipeline) Loads the CURATED, frozen historic layer from CSVs (no raw landing table — this data is static and editorially curated, sourced from Wikipedia/RSSSF/FIFA): | `_finish`, `_read_csv`, `_int`, `_player_map`, `_team_map`, `_team_finish_map`, `_resolve_player`, `flag_legends`, `load_player_history`, `load_team_history`, `validate`, `main`, `chk` |
| [backend/wc/wc_teams.py](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/backend/wc/wc_teams.py) | WC 2026 — FROZEN national-team constant (TM-001-safe) The 48 qualified nations + their Transfermarkt verein_id and group, harvested ONCE and VERIFIED via `wc/scrapers/harvest_team_ids.py` on 2026-05-30 against | Package marker / module configuration |

## Appendix G — Component-family inventory

These names identify retained implementation units, not 311 independent shipped features. Presence does not establish mounting; disabled World Cup, custom-cursor, and theme-toggle caveats remain applicable.

### (root) — 3 files

- [`GlassSurface.jsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/GlassSurface.jsx)
- [`season-switcher.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/season-switcher.tsx)
- [`text-flipping-board-demo.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/text-flipping-board-demo.tsx)

### account — 2 files

- [`account/avatar.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/account/avatar.tsx)
- [`account/username-editor.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/account/username-editor.tsx)

### admin — 4 files

- [`admin/build-actuals-control.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/admin/build-actuals-control.tsx)
- [`admin/build-whoscored-control.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/admin/build-whoscored-control.tsx)
- [`admin/release-control.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/admin/release-control.tsx)
- [`admin/score-match-control.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/admin/score-match-control.tsx)

### auth — 5 files

- [`auth/favourites-form.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/auth/favourites-form.tsx)
- [`auth/login-form.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/auth/login-form.tsx)
- [`auth/login-prompt-art.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/auth/login-prompt-art.tsx)
- [`auth/login-prompt-gate.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/auth/login-prompt-gate.tsx)
- [`auth/login-prompt.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/auth/login-prompt.tsx)

### cards — 6 files

- [`cards/did-you-know.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/cards/did-you-know.tsx)
- [`cards/feed-renderer.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/cards/feed-renderer.tsx)
- [`cards/head-to-head.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/cards/head-to-head.tsx)
- [`cards/match-result.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/cards/match-result.tsx)
- [`cards/mini-shot-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/cards/mini-shot-map.tsx)
- [`cards/stat-spark.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/cards/stat-spark.tsx)

### compare — 15 files

- [`compare/compare-back-link.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-back-link.tsx)
- [`compare/compare-button.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-button.tsx)
- [`compare/compare-general.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-general.tsx)
- [`compare/compare-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-header.tsx)
- [`compare/compare-heatmap.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-heatmap.tsx)
- [`compare/compare-radar.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-radar.tsx)
- [`compare/compare-shot-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-shot-map.tsx)
- [`compare/compare-stat-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/compare-stat-table.tsx)
- [`compare/fpl/compare-fpl-club.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/fpl/compare-fpl-club.tsx)
- [`compare/fpl/compare-fpl-detail.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/fpl/compare-fpl-detail.tsx)
- [`compare/fpl/compare-fpl-fixtures.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/fpl/compare-fpl-fixtures.tsx)
- [`compare/fpl/compare-fpl-form.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/fpl/compare-fpl-form.tsx)
- [`compare/fpl/compare-fpl-row.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/fpl/compare-fpl-row.tsx)
- [`compare/fpl/compare-fpl-section.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/fpl/compare-fpl-section.tsx)
- [`compare/player-search-modal.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/compare/player-search-modal.tsx)

### fantasy — 43 files

- [`fantasy/cells.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/cells.tsx)
- [`fantasy/dossier/dossier-column.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-column.tsx)
- [`fantasy/dossier/dossier-context.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-context.tsx)
- [`fantasy/dossier/dossier-section.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-section.tsx)
- [`fantasy/dossier/dossier-signals.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-signals.tsx)
- [`fantasy/dossier/dossier-slots.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-slots.tsx)
- [`fantasy/dossier/dossier-suggestions.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-suggestions.tsx)
- [`fantasy/dossier/dossier-where.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/dossier-where.tsx)
- [`fantasy/dossier/metrics.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/metrics.tsx)
- [`fantasy/dossier/player-dossier-panel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/player-dossier-panel.tsx)
- [`fantasy/dossier/player-dossier-sheet.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/player-dossier-sheet.tsx)
- [`fantasy/dossier/see-replacements-button.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/dossier/see-replacements-button.tsx)
- [`fantasy/fpl-chip-rail.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-chip-rail.tsx)
- [`fantasy/fpl-deadline-strip.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-deadline-strip.tsx)
- [`fantasy/fpl-deadline.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-deadline.tsx)
- [`fantasy/fpl-fixture-pill.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-fixture-pill.tsx)
- [`fantasy/fpl-gameweek-panel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-gameweek-panel.tsx)
- [`fantasy/fpl-gameweek-switcher.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-gameweek-switcher.tsx)
- [`fantasy/fpl-live-figure.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-live-figure.tsx)
- [`fantasy/fpl-manager-bar.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-manager-bar.tsx)
- [`fantasy/fpl-pitch-legend.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-pitch-legend.tsx)
- [`fantasy/fpl-pitch.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-pitch.tsx)
- [`fantasy/fpl-player-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-player-card.tsx)
- [`fantasy/fpl-player-photo.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-player-photo.tsx)
- [`fantasy/fpl-retry-button.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-retry-button.tsx)
- [`fantasy/fpl-squad-layout.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-squad-layout.tsx)
- [`fantasy/fpl-squad-notes.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-squad-notes.tsx)
- [`fantasy/fpl-state-notice.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-state-notice.tsx)
- [`fantasy/fpl-transfers-panel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/fpl-transfers-panel.tsx)
- [`fantasy/info-tip.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/info-tip.tsx)
- [`fantasy/manager-id-form.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/manager-id-form.tsx)
- [`fantasy/replacements/columns.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/columns.tsx)
- [`fantasy/replacements/fpl-card-select.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/fpl-card-select.tsx)
- [`fantasy/replacements/replacement-band.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/replacement-band.tsx)
- [`fantasy/replacements/replacement-panel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/replacement-panel.tsx)
- [`fantasy/replacements/replacement-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/replacement-table.tsx)
- [`fantasy/replacements/replacements-drawer.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/replacements-drawer.tsx)
- [`fantasy/replacements/replacements-section.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/replacements-section.tsx)
- [`fantasy/replacements/selection-context.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/selection-context.tsx)
- [`fantasy/replacements/stretch-step-toggle.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/stretch-step-toggle.tsx)
- [`fantasy/replacements/trend-line.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/replacements/trend-line.tsx)
- [`fantasy/showcase/fantasy-showcase.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/showcase/fantasy-showcase.tsx)
- [`fantasy/showcase/showcase-carousel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/fantasy/showcase/showcase-carousel.tsx)

### home — 31 files

- [`home/featured-match.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/featured-match.tsx)
- [`home/fixtures-section.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/fixtures-section.tsx)
- [`home/golden-boot-race.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/golden-boot-race.tsx)
- [`home/grade-leaders.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/grade-leaders.tsx)
- [`home/grade-tier-list.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/grade-tier-list.tsx)
- [`home/hub-backdrop.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/hub-backdrop.tsx)
- [`home/hub-hero.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/hub-hero.tsx)
- [`home/hub-route-gate.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/hub-route-gate.tsx)
- [`home/league-accent.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/league-accent.tsx)
- [`home/league-badge.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/league-badge.tsx)
- [`home/league-hero-facts.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/league-hero-facts.tsx)
- [`home/league-switcher.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/league-switcher.tsx)
- [`home/season-player-scatter.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/season-player-scatter.tsx)
- [`home/stat-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/stat-card.tsx)
- [`home/stat-carousel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/stat-carousel.tsx)
- [`home/this-month.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/this-month.tsx)
- [`home/title-race.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/title-race.tsx)
- [`home/top-performers.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/top-performers.tsx)
- [`home/toppermost-mobile-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/toppermost-mobile-card.tsx)
- [`home/toppermost-mobile.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/toppermost-mobile.tsx)
- [`home/trending-rail.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/trending-rail.tsx)
- [`home/ucl-band.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/ucl-band.tsx)
- [`home/viz/defensive-actions-thumb.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/viz/defensive-actions-thumb.tsx)
- [`home/viz/dribble-map-thumb.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/viz/dribble-map-thumb.tsx)
- [`home/viz/pass-map-thumb.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/viz/pass-map-thumb.tsx)
- [`home/viz/radar-chart-thumb.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/viz/radar-chart-thumb.tsx)
- [`home/viz/save-map-thumb.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/viz/save-map-thumb.tsx)
- [`home/viz/shot-map-thumb.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/viz/shot-map-thumb.tsx)
- [`home/weekly-performers-bento.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/weekly-performers-bento.tsx)
- [`home/weekly-performers.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/weekly-performers.tsx)
- [`home/xg-splits.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/home/xg-splits.tsx)

### kokonutui — 1 files

- [`kokonutui/beams-background.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/kokonutui/beams-background.tsx)

### layout — 15 files

- [`layout/account-nav.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/account-nav.tsx)
- [`layout/bottom-nav.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/bottom-nav.tsx)
- [`layout/contact-modal.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/contact-modal.tsx)
- [`layout/desktop-nav-links.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/desktop-nav-links.tsx)
- [`layout/desktop-search-pill.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/desktop-search-pill.tsx)
- [`layout/desktop-search.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/desktop-search.tsx)
- [`layout/footer.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/footer.tsx)
- [`layout/header-league-accent.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/header-league-accent.tsx)
- [`layout/header-league-chip.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/header-league-chip.tsx)
- [`layout/header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/header.tsx)
- [`layout/league-switch-loader.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/league-switch-loader.tsx)
- [`layout/mobile-league-pill.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/mobile-league-pill.tsx)
- [`layout/pwa-install-banner.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/pwa-install-banner.tsx)
- [`layout/site-ticker.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/site-ticker.tsx)
- [`layout/theme-toggle.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/layout/theme-toggle.tsx)

### leagues — 1 files

- [`leagues/leagues-ticker.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/leagues/leagues-ticker.tsx)

### match — 19 files

- [`match/back-link.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/back-link.tsx)
- [`match/flank-attack.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/flank-attack.tsx)
- [`match/formation-display.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/formation-display.tsx)
- [`match/icons/goal-icon.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/icons/goal-icon.tsx)
- [`match/key-events-timeline.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/key-events-timeline.tsx)
- [`match/match-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-header.tsx)
- [`match/match-heatmap.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-heatmap.tsx)
- [`match/match-highlight-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-highlight-card.tsx)
- [`match/match-momentum-tide.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-momentum-tide.tsx)
- [`match/match-momentum.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-momentum.tsx)
- [`match/match-pass-network.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-pass-network.tsx)
- [`match/match-preview.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-preview.tsx)
- [`match/match-tabs.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/match-tabs.tsx)
- [`match/player-scatter.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/player-scatter.tsx)
- [`match/shot-details.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/shot-details.tsx)
- [`match/shot-map-encoding.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/shot-map-encoding.tsx)
- [`match/shot-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/shot-map.tsx)
- [`match/stat-bars.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/stat-bars.tsx)
- [`match/xg-bar.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/match/xg-bar.tsx)

### motion-primitives — 2 files

- [`motion-primitives/infinite-slider.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/motion-primitives/infinite-slider.tsx)
- [`motion-primitives/text-loop.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/motion-primitives/text-loop.tsx)

### player — 31 files

- [`player/advanced-stats.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/advanced-stats.tsx)
- [`player/contract-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/contract-card.tsx)
- [`player/defensive-actions-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/defensive-actions-map.tsx)
- [`player/defensive-map-parts.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/defensive-map-parts.tsx)
- [`player/fpl/fpl-defcon.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/fpl/fpl-defcon.tsx)
- [`player/fpl/fpl-form-bars.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/fpl/fpl-form-bars.tsx)
- [`player/fpl/fpl-metric-block.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/fpl/fpl-metric-block.tsx)
- [`player/fpl/fpl-panel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/fpl/fpl-panel.tsx)
- [`player/gk-action-breakdown.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/gk-action-breakdown.tsx)
- [`player/gk-save-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/gk-save-map.tsx)
- [`player/gk-sweeper-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/gk-sweeper-map.tsx)
- [`player/heatmap-zones.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/heatmap-zones.tsx)
- [`player/key-stats-scroller.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/key-stats-scroller.tsx)
- [`player/key-stats-strip.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/key-stats-strip.tsx)
- [`player/key-stats-tiles.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/key-stats-tiles.tsx)
- [`player/match-filter-strip.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/match-filter-strip.tsx)
- [`player/pass-map-desktop.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/pass-map-desktop.tsx)
- [`player/pass-map-flow.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/pass-map-flow.tsx)
- [`player/pass-map-mobile.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/pass-map-mobile.tsx)
- [`player/pass-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/pass-map.tsx)
- [`player/player-grade-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/player-grade-card.tsx)
- [`player/player-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/player-header.tsx)
- [`player/position-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/position-card.tsx)
- [`player/radar-chart.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/radar-chart.tsx)
- [`player/season-stats-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/season-stats-table.tsx)
- [`player/shot-map-desktop.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/shot-map-desktop.tsx)
- [`player/shot-map-full.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/shot-map-full.tsx)
- [`player/shot-map-mobile.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/shot-map-mobile.tsx)
- [`player/shot-map-parts.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/shot-map-parts.tsx)
- [`player/touch-heatmap.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/touch-heatmap.tsx)
- [`player/venue-icon.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/player/venue-icon.tsx)

### predict — 6 files

- [`predict/formation-input.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/predict/formation-input.tsx)
- [`predict/pass-links-input.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/predict/pass-links-input.tsx)
- [`predict/predict-cta.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/predict/predict-cta.tsx)
- [`predict/predict-form.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/predict/predict-form.tsx)
- [`predict/prediction-results.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/predict/prediction-results.tsx)
- [`predict/shot-map-input.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/predict/shot-map-input.tsx)

### search — 7 files

- [`search/player-search-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/player-search-card.tsx)
- [`search/search-input.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/search-input.tsx)
- [`search/search-modal.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/search-modal.tsx)
- [`search/search-result-row.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/search-result-row.tsx)
- [`search/team-search-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/team-search-card.tsx)
- [`search/wc-match-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/wc-match-card.tsx)
- [`search/wc-nation-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/search/wc-nation-card.tsx)

### team — 22 files

- [`team/chance-heatmap.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/chance-heatmap.tsx)
- [`team/formation-pitch.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/formation-pitch.tsx)
- [`team/foul-matrix.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/foul-matrix.tsx)
- [`team/goal-timing-chart.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/goal-timing-chart.tsx)
- [`team/match-list.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/match-list.tsx)
- [`team/media-grid.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/media-grid.tsx)
- [`team/pass-network.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/pass-network.tsx)
- [`team/ppda-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/ppda-table.tsx)
- [`team/press-height-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/press-height-table.tsx)
- [`team/pressing-zone-heatmap.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/pressing-zone-heatmap.tsx)
- [`team/season-trajectory.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/season-trajectory.tsx)
- [`team/squad-list.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/squad-list.tsx)
- [`team/standings-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/standings-table.tsx)
- [`team/team-chance-creation.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-chance-creation.tsx)
- [`team/team-fixtures.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-fixtures.tsx)
- [`team/team-foul-board.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-foul-board.tsx)
- [`team/team-goal-timing.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-goal-timing.tsx)
- [`team/team-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-header.tsx)
- [`team/team-pressing-board.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-pressing-board.tsx)
- [`team/team-pressing-zones.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-pressing-zones.tsx)
- [`team/team-standings.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-standings.tsx)
- [`team/team-tabs.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/team/team-tabs.tsx)

### ucl — 10 files

- [`ucl/ucl-bracket.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-bracket.tsx)
- [`ucl/ucl-key-events.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-key-events.tsx)
- [`ucl/ucl-lineup.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-lineup.tsx)
- [`ucl/ucl-match-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-match-card.tsx)
- [`ucl/ucl-match-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-match-header.tsx)
- [`ucl/ucl-momentum-chart.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-momentum-chart.tsx)
- [`ucl/ucl-player-ratings.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-player-ratings.tsx)
- [`ucl/ucl-shot-map.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-shot-map.tsx)
- [`ucl/ucl-team-stats.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-team-stats.tsx)
- [`ucl/ucl-xg-curve.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ucl/ucl-xg-curve.tsx)

### ui — 12 files

- [`ui/animated-theme-toggler.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/animated-theme-toggler.tsx)
- [`ui/custom-cursor.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/custom-cursor.tsx)
- [`ui/local-time.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/local-time.tsx)
- [`ui/overlay-panel.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/overlay-panel.tsx)
- [`ui/pinch-zoom.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/pinch-zoom.tsx)
- [`ui/ripple-button.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/ripple-button.tsx)
- [`ui/scroll-fade.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/scroll-fade.tsx)
- [`ui/share-button.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/share-button.tsx)
- [`ui/shareable.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/shareable.tsx)
- [`ui/shared-card-arrival.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/shared-card-arrival.tsx)
- [`ui/skeleton.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/skeleton.tsx)
- [`ui/text-flipping-board.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/ui/text-flipping-board.tsx)

### wc — 76 files

- [`wc/bracket-teaser.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket-teaser.tsx)
- [`wc/bracket/bracket-canvas.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/bracket-canvas.tsx)
- [`wc/bracket/connector-layer.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/connector-layer.tsx)
- [`wc/bracket/group-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/group-card.tsx)
- [`wc/bracket/groups-block.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/groups-block.tsx)
- [`wc/bracket/hint.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/hint.tsx)
- [`wc/bracket/knockout-column.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/knockout-column.tsx)
- [`wc/bracket/match-node.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/match-node.tsx)
- [`wc/bracket/tournament-bracket.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/tournament-bracket.tsx)
- [`wc/bracket/zoom-scrubber.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/bracket/zoom-scrubber.tsx)
- [`wc/group-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/group-card.tsx)
- [`wc/group-fixtures.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/group-fixtures.tsx)
- [`wc/group-standings-table.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/group-standings-table.tsx)
- [`wc/groups-grid.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/groups-grid.tsx)
- [`wc/kickoff-time.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/kickoff-time.tsx)
- [`wc/leaderboard-match-select.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/leaderboard-match-select.tsx)
- [`wc/nation-card.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/nation-card.tsx)
- [`wc/nation-row.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/nation-row.tsx)
- [`wc/player-age.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/player-age.tsx)
- [`wc/teams-grid.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/teams-grid.tsx)
- [`wc/wc-champion-celebration.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-champion-celebration.tsx)
- [`wc/wc-coming-soon.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-coming-soon.tsx)
- [`wc/wc-compare-button.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-compare-button.tsx)
- [`wc/wc-countdown.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-countdown.tsx)
- [`wc/wc-featured-match.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-featured-match.tsx)
- [`wc/wc-fixtures-strip.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-fixtures-strip.tsx)
- [`wc/wc-fixtures-ticker.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-fixtures-ticker.tsx)
- [`wc/wc-group-team-of-the-group.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-group-team-of-the-group.tsx)
- [`wc/wc-hero-ticker.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-hero-ticker.tsx)
- [`wc/wc-hero.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-hero.tsx)
- [`wc/wc-history-comparison.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-history-comparison.tsx)
- [`wc/wc-last-dance.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-last-dance.tsx)
- [`wc/wc-live-ball.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-live-ball.tsx)
- [`wc/wc-live-region.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-live-region.tsx)
- [`wc/wc-maps-placeholder.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-maps-placeholder.tsx)
- [`wc/wc-match-analysis.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-match-analysis.tsx)
- [`wc/wc-match-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-match-header.tsx)
- [`wc/wc-match-highlights.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-match-highlights.tsx)
- [`wc/wc-match-odds.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-match-odds.tsx)
- [`wc/wc-match-recap.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-match-recap.tsx)
- [`wc/wc-matchday-heroes.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-matchday-heroes.tsx)
- [`wc/wc-player-badges.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-badges.tsx)
- [`wc/wc-player-grades.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-grades.tsx)
- [`wc/wc-player-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-header.tsx)
- [`wc/wc-player-journey.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-journey.tsx)
- [`wc/wc-player-maps.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-maps.tsx)
- [`wc/wc-player-radar.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-radar.tsx)
- [`wc/wc-player-scatter.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-player-scatter.tsx)
- [`wc/wc-players-to-watch.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-players-to-watch.tsx)
- [`wc/wc-predict-promo.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-predict-promo.tsx)
- [`wc/wc-prematch-lineups.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-prematch-lineups.tsx)
- [`wc/wc-prematch-stakes.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-prematch-stakes.tsx)
- [`wc/wc-prose-block.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-prose-block.tsx)
- [`wc/wc-road-to-here.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-road-to-here.tsx)
- [`wc/wc-season-form.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-season-form.tsx)
- [`wc/wc-season-totals.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-season-totals.tsx)
- [`wc/wc-shell.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-shell.tsx)
- [`wc/wc-squad.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-squad.tsx)
- [`wc/wc-standout-grades-client.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-standout-grades-client.tsx)
- [`wc/wc-standout-grades.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-standout-grades.tsx)
- [`wc/wc-stat-insight-tile.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-stat-insight-tile.tsx)
- [`wc/wc-tabs.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-tabs.tsx)
- [`wc/wc-tactical-breakdown.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-tactical-breakdown.tsx)
- [`wc/wc-team-analytics.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-team-analytics.tsx)
- [`wc/wc-team-group.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-team-group.tsx)
- [`wc/wc-team-header.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-team-header.tsx)
- [`wc/wc-team-history.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-team-history.tsx)
- [`wc/wc-team-lineups.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-team-lineups.tsx)
- [`wc/wc-team-media.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-team-media.tsx)
- [`wc/wc-top-scorers.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-top-scorers.tsx)
- [`wc/wc-tournament-pulse.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-tournament-pulse.tsx)
- [`wc/wc-tournament-stats-client.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-tournament-stats-client.tsx)
- [`wc/wc-tournament-stats.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-tournament-stats.tsx)
- [`wc/wc-trophy-cabinet.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-trophy-cabinet.tsx)
- [`wc/wc-trophy-list.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/wc-trophy-list.tsx)
- [`wc/win-badge.tsx`](https://github.com/ARNAV2684/Flickstat/blob/2aeca73c67948dd832c51ab3e027469747d43c22/frontend/components/wc/win-badge.tsx)

## Appendix H — All measured lifetime country/territory codes

April 11–November 15, 2026. Two non-overlapping API result sets were reconciled; totals equal the lifetime count endpoint. Codes are retained exactly, including territory codes. Visitors are daily-reset analytics identifiers, not lifetime-distinct people.

| Code | Visitors | Page views |
|---|---:|---:|
| CN | 6,096 | 6,979 |
| IN | 2,194 | 15,845 |
| US | 1,660 | 3,480 |
| SG | 899 | 1,611 |
| GB | 414 | 1,855 |
| BR | 125 | 277 |
| DE | 104 | 272 |
| ES | 102 | 1,111 |
| ID | 89 | 262 |
| CA | 85 | 1,001 |
| VN | 81 | 155 |
| CO | 75 | 165 |
| NG | 63 | 231 |
| FR | 62 | 184 |
| MX | 51 | 130 |
| NL | 47 | 111 |
| MY | 45 | 150 |
| AU | 42 | 157 |
| KR | 42 | 199 |
| AR | 39 | 147 |
| GH | 37 | 183 |
| JP | 37 | 112 |
| BD | 36 | 90 |
| IT | 36 | 176 |
| IE | 34 | 85 |
| HK | 33 | 118 |
| PH | 28 | 30 |
| RU | 28 | 37 |
| TR | 28 | 69 |
| SA | 26 | 112 |
| EC | 24 | 30 |
| DZ | 22 | 128 |
| FI | 22 | 65 |
| PL | 21 | 91 |
| SE | 21 | 89 |
| ZA | 21 | 70 |
| AE | 20 | 55 |
| TH | 19 | 60 |
| KE | 18 | 43 |
| VE | 18 | 18 |
| PT | 16 | 58 |
| EG | 15 | 25 |
| KZ | 15 | 17 |
| CL | 14 | 57 |
| MA | 14 | 78 |
| PK | 14 | 18 |
| AT | 12 | 31 |
| TW | 12 | 21 |
| DK | 10 | 61 |
| ET | 10 | 31 |
| GR | 10 | 26 |
| HR | 10 | 45 |
| BE | 9 | 43 |
| IQ | 9 | 19 |
| RO | 8 | 34 |
| UA | 8 | 13 |
| AO | 7 | 25 |
| CH | 7 | 13 |
| HU | 7 | 10 |
| NP | 7 | 8 |
| UY | 7 | 8 |
| CZ | 6 | 7 |
| EE | 6 | 11 |
| KH | 6 | 7 |
| LT | 6 | 8 |
| PE | 6 | 7 |
| RS | 6 | 15 |
| JO | 5 | 10 |
| QA | 5 | 21 |
| TN | 5 | 17 |
| TZ | 5 | 16 |
| BG | 4 | 5 |
| NO | 4 | 10 |
| UG | 4 | 13 |
| AL | 3 | 3 |
| AZ | 3 | 5 |
| BH | 3 | 3 |
| CR | 3 | 3 |
| DO | 3 | 3 |
| GT | 3 | 3 |
| MD | 3 | 8 |
| MK | 3 | 5 |
| BO | 2 | 13 |
| HN | 2 | 2 |
| IM | 2 | 13 |
| KW | 2 | 5 |
| MT | 2 | 3 |
| MU | 2 | 2 |
| NZ | 2 | 6 |
| OM | 2 | 2 |
| SD | 2 | 5 |
| SK | 2 | 2 |
| TT | 2 | 2 |
| UZ | 2 | 2 |
| ZM | 2 | 8 |
| BA | 1 | 1 |
| BF | 1 | 1 |
| BS | 1 | 1 |
| CI | 1 | 2 |
| CV | 1 | 1 |
| CY | 1 | 1 |
| DM | 1 | 1 |
| IL | 1 | 1 |
| IR | 1 | 1 |
| IS | 1 | 1 |
| JM | 1 | 1 |
| KN | 1 | 1 |
| LA | 1 | 1 |
| LB | 1 | 13 |
| LC | 1 | 1 |
| LV | 1 | 1 |
| LY | 1 | 2 |
| MN | 1 | 2 |
| MZ | 1 | 5 |
| PA | 1 | 1 |
| PY | 1 | 1 |
| RW | 1 | 1 |
| SI | 1 | 5 |
| SN | 1 | 1 |
| SO | 1 | 1 |
| XK | 1 | 1 |
| **Total — 121 codes** | **13,209** | **36,918** |

## Appendix I — Complete tracked-file manifest

All 850 tracked paths at the selected revision. This is an audit-coverage manifest; it does not reproduce source files, credentials, or private runtime configuration values. A filename alone is not a product achievement.

```text
.github/workflows/_pipeline-club.yml
.github/workflows/ci.yml
.github/workflows/scheduled-epl.yml
.github/workflows/scheduled-fpl-history.yml
.github/workflows/scheduled-fpl.yml
.github/workflows/scheduled-laliga.yml
.github/workflows/scheduled-wc-analysis.yml
.github/workflows/scheduled-wc-live.yml
.github/workflows/scheduled-wc-pipeline.yml
.gitignore
README.md
backend/.env.example
backend/.gitignore
backend/CLAUDE.md
backend/FPL_FRONTEND_HANDOFF.md
backend/FPL_MANAGER_DATASET_DB_DESIGN.md
backend/FPL_MANAGER_DATASET_DESIGN.md
backend/KNOWN_ISSUES.md
backend/RESOLVER.md
backend/config/__init__.py
backend/config/settings.py
backend/db/__init__.py
backend/db/client.py
backend/db/schemas.sql
backend/enrichment/__init__.py
backend/enrichment/thesportsdb.py
backend/enrichment/thesportsdb_ucl.py
backend/fantasy/api/client.py
backend/fantasy/api/endpoints.py
backend/fantasy/services/bootstrap.py
backend/fantasy/services/fixtures.py
backend/fantasy/services/leagues.py
backend/fantasy/services/live.py
backend/fantasy/services/manager.py
backend/fantasy/services/master.py
backend/fantasy/services/picks.py
backend/fantasy/services/player.py
backend/match-resolver-plan.md
backend/requirements.txt
backend/resolver-plan.md
backend/resolver/__init__.py
backend/resolver/cleanup_ws_dupes.py
backend/resolver/manual_merges.py
backend/resolver/match_resolver.py
backend/resolver/resolver_fpl.py
backend/resolver/resolver_players.py
backend/resolver/team_resolver.py
backend/scrapers/__init__.py
backend/scrapers/bsd.py
backend/scrapers/fpl.py
backend/scrapers/fpl_history.py
backend/scrapers/transfermarkt.py
backend/scrapers/understat.py
backend/scrapers/understat_stats_update.py
backend/scrapers/whoscored_events.py
backend/scrapers/whoscored_lineups.py
backend/scrapers/whoscored_profiles.py
backend/scrapers/whoscored_stats_update.py
backend/scripts/backfill_kickoff_times.py
backend/scripts/backfill_partial_matches.py
backend/scripts/repair_tm_team_labels.py
backend/scripts/run_fpl_pipeline.py
backend/scripts/run_pipeline.py
backend/tests/__init__.py
backend/tests/test_helpers.py
backend/tests/test_pipeline_resilience.py
backend/tests/test_resolver.py
backend/tests/test_resolver_name_matching.py
backend/tests/test_resume_cutoffs.py
backend/utils/__init__.py
backend/utils/helpers.py
backend/utils/logger.py
backend/utils/page_retry.py
backend/wc/FRONTEND_HANDOFF.md
backend/wc/LIVE_PIPELINE_HANDOFF.md
backend/wc/REVALIDATION_CONTRACT.md
backend/wc/__init__.py
backend/wc/deploy/Dockerfile
backend/wc/deploy/README.md
backend/wc/deploy/live-relay.service
backend/wc/deploy/requirements-relay.txt
backend/wc/enrichment/__init__.py
backend/wc/enrichment/legend_trophies.py
backend/wc/enrichment/thesportsdb.py
backend/wc/exports/__init__.py
backend/wc/exports/colours.py
backend/wc/exports/heatmap_render.py
backend/wc/exports/mplsoccer_export.py
backend/wc/exports/viz.py
backend/wc/resolver/__init__.py
backend/wc/resolver/knockout.py
backend/wc/resolver/resolver.py
backend/wc/scrapers/__init__.py
backend/wc/scrapers/_ws_overrides.json
backend/wc/scrapers/bsd.py
backend/wc/scrapers/bsd_squads.py
backend/wc/scrapers/harvest_team_ids.py
backend/wc/scrapers/transfermarkt.py
backend/wc/scrapers/whoscored_events.py
backend/wc/scrapers/whoscored_lineups.py
backend/wc/scrapers/whoscored_profiles.py
backend/wc/scripts/__init__.py
backend/wc/scripts/live_relay.py
backend/wc/scripts/run_live_pipeline.py
backend/wc/scripts/run_squad_update.py
backend/wc/scripts/sync_bsd_matches.py
backend/wc/seed/__init__.py
backend/wc/seed/data/wc_fixtures.csv
backend/wc/seed/data/wc_legends.csv
backend/wc/seed/data/wc_player_history.csv
backend/wc/seed/data/wc_team_history.csv
backend/wc/seed/fixtures.py
backend/wc/seed/historic.py
backend/wc/wc_teams.py
docs/BOT_PROTECTION.md
docs/CHANGELOG_APR9-10.txt
docs/FRONTEND_PLAN.md
docs/LENS_PROJECT_BRIEF.md
docs/PHASE1_SYSTEM_DESIGN.md
docs/PREDICTION_GAME_SPEC.md
docs/SPRINT_PLAN_2.1-2.4.md
docs/SPRINT_PLAN_PREDICTION.md
fpl_api_reference.md
frontend/.gitignore
frontend/AGENTS.md
frontend/CLAUDE.md
frontend/CONVENTIONS.md
frontend/README.md
frontend/RENDERING_STRATEGY_PLAN.md
frontend/app/(auth)/actions.ts
frontend/app/(auth)/login/page.tsx
frontend/app/(auth)/welcome/page.tsx
frontend/app/about/page.tsx
frontend/app/account/page.tsx
frontend/app/admin/results/page.tsx
frontend/app/api/matches/route.ts
frontend/app/api/og/compare/[slugA]/[slugB]/route.tsx
frontend/app/api/og/match/[slug]/route.tsx
frontend/app/api/og/player/[slug]/route.tsx
frontend/app/api/og/team/[slug]/route.tsx
frontend/app/api/revalidate/route.ts
frontend/app/api/search/route.ts
frontend/app/api/wc/lineup/route.ts
frontend/app/api/wc/live/route.ts
frontend/app/auth/callback/route.ts
frontend/app/auth/confirm/route.ts
frontend/app/compare/[slugA]/[slugB]/loading.tsx
frontend/app/compare/[slugA]/[slugB]/page.tsx
frontend/app/dev/overlay-harness/harness.tsx
frontend/app/dev/overlay-harness/page.tsx
frontend/app/fantasy/connect/page.tsx
frontend/app/fantasy/page.tsx
frontend/app/fantasy/team/layout.tsx
frontend/app/fantasy/team/page.tsx
frontend/app/favicon.ico
frontend/app/fpl/page.tsx
frontend/app/globals.css
frontend/app/layout.tsx
frontend/app/leagues/[competition]/home-content.tsx
frontend/app/leagues/[competition]/loading.tsx
frontend/app/leagues/[competition]/page.tsx
frontend/app/leagues/[competition]/skeletons.tsx
frontend/app/leagues/page.tsx
frontend/app/match/[slug]/loading.tsx
frontend/app/match/[slug]/not-found.tsx
frontend/app/match/[slug]/page.tsx
frontend/app/matches/matches-client.tsx
frontend/app/matches/page.tsx
frontend/app/not-found.tsx
frontend/app/opengraph-image.tsx
frontend/app/page.tsx
frontend/app/player/[slug]/loading.tsx
frontend/app/player/[slug]/page.tsx
frontend/app/privacy/page.tsx
frontend/app/robots.ts
frontend/app/search/loading.tsx
frontend/app/search/page.tsx
frontend/app/sitemap.ts
frontend/app/stats-export/route.ts
frontend/app/team/[slug]/loading.tsx
frontend/app/team/[slug]/page.tsx
frontend/app/ucl/[season]/match/[event_id]/page.tsx
frontend/app/ucl/[season]/page.tsx
frontend/app/worldcup/bracket/loading.tsx
frontend/app/worldcup/bracket/page.tsx
frontend/app/worldcup/compare/[slugA]/[slugB]/page.tsx
frontend/app/worldcup/group/[id]/page.tsx
frontend/app/worldcup/leaderboard/page.tsx
frontend/app/worldcup/match/[match_no]/page.tsx
frontend/app/worldcup/match/[match_no]/predict/page.tsx
frontend/app/worldcup/page.tsx
frontend/app/worldcup/player/[slug]/loading.tsx
frontend/app/worldcup/player/[slug]/page.tsx
frontend/app/worldcup/stats/page.tsx
frontend/app/worldcup/team/[slug]/page.tsx
frontend/app/worldcup/teams/page.tsx
frontend/app/worldcup/wc-hub-content.tsx
frontend/color.js
frontend/components.json
frontend/components/GlassSurface.css
frontend/components/GlassSurface.jsx
frontend/components/account/avatar.tsx
frontend/components/account/username-editor.tsx
frontend/components/admin/build-actuals-control.tsx
frontend/components/admin/build-whoscored-control.tsx
frontend/components/admin/release-control.tsx
frontend/components/admin/score-match-control.tsx
frontend/components/auth/favourites-form.tsx
frontend/components/auth/login-form.tsx
frontend/components/auth/login-prompt-art.tsx
frontend/components/auth/login-prompt-gate.tsx
frontend/components/auth/login-prompt.tsx
frontend/components/cards/did-you-know.tsx
frontend/components/cards/feed-renderer.tsx
frontend/components/cards/head-to-head.tsx
frontend/components/cards/match-result.tsx
frontend/components/cards/mini-shot-map.tsx
frontend/components/cards/stat-spark.tsx
frontend/components/compare/compare-back-link.tsx
frontend/components/compare/compare-button.tsx
frontend/components/compare/compare-general.tsx
frontend/components/compare/compare-header.tsx
frontend/components/compare/compare-heatmap.tsx
frontend/components/compare/compare-radar.tsx
frontend/components/compare/compare-shot-map.tsx
frontend/components/compare/compare-stat-table.tsx
frontend/components/compare/fpl/compare-fpl-club.tsx
frontend/components/compare/fpl/compare-fpl-detail.tsx
frontend/components/compare/fpl/compare-fpl-fixtures.tsx
frontend/components/compare/fpl/compare-fpl-form.tsx
frontend/components/compare/fpl/compare-fpl-row.tsx
frontend/components/compare/fpl/compare-fpl-section.tsx
frontend/components/compare/player-search-modal.tsx
frontend/components/fantasy/cells.tsx
frontend/components/fantasy/dossier/dossier-column.tsx
frontend/components/fantasy/dossier/dossier-context.tsx
frontend/components/fantasy/dossier/dossier-section.tsx
frontend/components/fantasy/dossier/dossier-signals.tsx
frontend/components/fantasy/dossier/dossier-slots.tsx
frontend/components/fantasy/dossier/dossier-suggestions.tsx
frontend/components/fantasy/dossier/dossier-where.tsx
frontend/components/fantasy/dossier/metrics.tsx
frontend/components/fantasy/dossier/player-dossier-panel.tsx
frontend/components/fantasy/dossier/player-dossier-sheet.tsx
frontend/components/fantasy/dossier/see-replacements-button.tsx
frontend/components/fantasy/fpl-chip-rail.tsx
frontend/components/fantasy/fpl-deadline-strip.tsx
frontend/components/fantasy/fpl-deadline.tsx
frontend/components/fantasy/fpl-fixture-pill.tsx
frontend/components/fantasy/fpl-gameweek-panel.tsx
frontend/components/fantasy/fpl-gameweek-switcher.tsx
frontend/components/fantasy/fpl-live-figure.tsx
frontend/components/fantasy/fpl-manager-bar.tsx
frontend/components/fantasy/fpl-pitch-legend.tsx
frontend/components/fantasy/fpl-pitch.tsx
frontend/components/fantasy/fpl-player-card.tsx
frontend/components/fantasy/fpl-player-photo.tsx
frontend/components/fantasy/fpl-retry-button.tsx
frontend/components/fantasy/fpl-squad-layout.tsx
frontend/components/fantasy/fpl-squad-notes.tsx
frontend/components/fantasy/fpl-squad-signals.ts
frontend/components/fantasy/fpl-state-notice.tsx
frontend/components/fantasy/fpl-transfers-panel.tsx
frontend/components/fantasy/info-tip.tsx
frontend/components/fantasy/manager-id-form.tsx
frontend/components/fantasy/replacements/columns.tsx
frontend/components/fantasy/replacements/fpl-card-select.tsx
frontend/components/fantasy/replacements/replacement-band.tsx
frontend/components/fantasy/replacements/replacement-panel.tsx
frontend/components/fantasy/replacements/replacement-table.tsx
frontend/components/fantasy/replacements/replacements-drawer.tsx
frontend/components/fantasy/replacements/replacements-section.tsx
frontend/components/fantasy/replacements/selection-context.tsx
frontend/components/fantasy/replacements/stretch-step-toggle.tsx
frontend/components/fantasy/replacements/trend-line.tsx
frontend/components/fantasy/showcase/fantasy-showcase.tsx
frontend/components/fantasy/showcase/showcase-carousel.tsx
frontend/components/home/featured-match.tsx
frontend/components/home/fixtures-section.tsx
frontend/components/home/golden-boot-race.tsx
frontend/components/home/grade-leaders.tsx
frontend/components/home/grade-tier-list.tsx
frontend/components/home/hub-backdrop.tsx
frontend/components/home/hub-hero.tsx
frontend/components/home/hub-route-gate.tsx
frontend/components/home/league-accent.tsx
frontend/components/home/league-badge.tsx
frontend/components/home/league-hero-facts.tsx
frontend/components/home/league-switcher.tsx
frontend/components/home/season-player-scatter.tsx
frontend/components/home/stat-card.tsx
frontend/components/home/stat-carousel.tsx
frontend/components/home/this-month.tsx
frontend/components/home/title-race.tsx
frontend/components/home/top-performers.tsx
frontend/components/home/toppermost-mobile-card.tsx
frontend/components/home/toppermost-mobile.tsx
frontend/components/home/trending-rail.tsx
frontend/components/home/ucl-band.tsx
frontend/components/home/viz/defensive-actions-thumb.tsx
frontend/components/home/viz/dribble-map-thumb.tsx
frontend/components/home/viz/pass-map-thumb.tsx
frontend/components/home/viz/radar-chart-thumb.tsx
frontend/components/home/viz/save-map-thumb.tsx
frontend/components/home/viz/shot-map-thumb.tsx
frontend/components/home/weekly-performers-bento.tsx
frontend/components/home/weekly-performers.tsx
frontend/components/home/xg-splits.tsx
frontend/components/kokonutui/beams-background.tsx
frontend/components/layout/account-nav.tsx
frontend/components/layout/bottom-nav.tsx
frontend/components/layout/contact-modal.tsx
frontend/components/layout/desktop-nav-links.tsx
frontend/components/layout/desktop-search-pill.tsx
frontend/components/layout/desktop-search.tsx
frontend/components/layout/footer.tsx
frontend/components/layout/header-league-accent.tsx
frontend/components/layout/header-league-chip.tsx
frontend/components/layout/header.tsx
frontend/components/layout/league-switch-loader.tsx
frontend/components/layout/mobile-league-pill.tsx
frontend/components/layout/pwa-install-banner.tsx
frontend/components/layout/site-ticker.tsx
frontend/components/layout/theme-toggle.tsx
frontend/components/leagues/leagues-ticker.tsx
frontend/components/match/back-link.tsx
frontend/components/match/flank-attack.tsx
frontend/components/match/formation-display.tsx
frontend/components/match/icons/goal-icon.tsx
frontend/components/match/key-events-timeline.tsx
frontend/components/match/match-header.tsx
frontend/components/match/match-heatmap.tsx
frontend/components/match/match-highlight-card.tsx
frontend/components/match/match-momentum-tide.tsx
frontend/components/match/match-momentum.tsx
frontend/components/match/match-pass-network.tsx
frontend/components/match/match-preview.tsx
frontend/components/match/match-tabs.tsx
frontend/components/match/player-scatter.tsx
frontend/components/match/shot-details.tsx
frontend/components/match/shot-map-encoding.tsx
frontend/components/match/shot-map.tsx
frontend/components/match/stat-bars.tsx
frontend/components/match/xg-bar.tsx
frontend/components/motion-primitives/infinite-slider.tsx
frontend/components/motion-primitives/text-loop.tsx
frontend/components/player/advanced-stats.tsx
frontend/components/player/contract-card.tsx
frontend/components/player/defensive-actions-map.tsx
frontend/components/player/defensive-map-parts.tsx
frontend/components/player/fpl/fpl-defcon.tsx
frontend/components/player/fpl/fpl-form-bars.tsx
frontend/components/player/fpl/fpl-metric-block.tsx
frontend/components/player/fpl/fpl-panel.tsx
frontend/components/player/gk-action-breakdown.tsx
frontend/components/player/gk-save-map.tsx
frontend/components/player/gk-sweeper-map.tsx
frontend/components/player/heatmap-zones.tsx
frontend/components/player/key-stats-scroller.tsx
frontend/components/player/key-stats-strip.tsx
frontend/components/player/key-stats-tiles.tsx
frontend/components/player/match-filter-strip.tsx
frontend/components/player/pass-map-desktop.tsx
frontend/components/player/pass-map-flow.tsx
frontend/components/player/pass-map-geometry.ts
frontend/components/player/pass-map-mobile.tsx
frontend/components/player/pass-map.tsx
frontend/components/player/player-grade-card.tsx
frontend/components/player/player-header.tsx
frontend/components/player/position-card.tsx
frontend/components/player/radar-chart.tsx
frontend/components/player/season-stats-table.tsx
frontend/components/player/shot-map-desktop.tsx
frontend/components/player/shot-map-full.tsx
frontend/components/player/shot-map-mobile.tsx
frontend/components/player/shot-map-parts.tsx
frontend/components/player/touch-heatmap.tsx
frontend/components/player/use-defensive-map-model.ts
frontend/components/player/use-heatmap-model.ts
frontend/components/player/use-pass-map-model.ts
frontend/components/player/use-shot-map-model.ts
frontend/components/player/venue-icon.tsx
frontend/components/predict/formation-input.tsx
frontend/components/predict/pass-links-input.tsx
frontend/components/predict/predict-cta.tsx
frontend/components/predict/predict-form.tsx
frontend/components/predict/prediction-results.tsx
frontend/components/predict/shot-map-input.tsx
frontend/components/search/player-search-card.tsx
frontend/components/search/recent-item.ts
frontend/components/search/recent-searches-actions.ts
frontend/components/search/recent-searches.ts
frontend/components/search/search-input.tsx
frontend/components/search/search-modal.tsx
frontend/components/search/search-result-row.tsx
frontend/components/search/team-search-card.tsx
frontend/components/search/wc-match-card.tsx
frontend/components/search/wc-nation-card.tsx
frontend/components/season-switcher.tsx
frontend/components/team/chance-heatmap.tsx
frontend/components/team/formation-pitch.tsx
frontend/components/team/foul-matrix.tsx
frontend/components/team/goal-timing-chart.tsx
frontend/components/team/match-list.tsx
frontend/components/team/media-grid.tsx
frontend/components/team/pass-network.tsx
frontend/components/team/ppda-table.tsx
frontend/components/team/press-height-table.tsx
frontend/components/team/pressing-zone-heatmap.tsx
frontend/components/team/season-trajectory-model.ts
frontend/components/team/season-trajectory.tsx
frontend/components/team/squad-list.tsx
frontend/components/team/standings-table.tsx
frontend/components/team/team-chance-creation.tsx
frontend/components/team/team-chance-model.ts
frontend/components/team/team-fixtures-model.ts
frontend/components/team/team-fixtures.tsx
frontend/components/team/team-foul-board-model.ts
frontend/components/team/team-foul-board.tsx
frontend/components/team/team-goal-timing-model.ts
frontend/components/team/team-goal-timing.tsx
frontend/components/team/team-header-model.ts
frontend/components/team/team-header.tsx
frontend/components/team/team-pressing-board-model.ts
frontend/components/team/team-pressing-board.tsx
frontend/components/team/team-pressing-model.ts
frontend/components/team/team-pressing-zones.tsx
frontend/components/team/team-standings-model.ts
frontend/components/team/team-standings.tsx
frontend/components/team/team-tabs.tsx
frontend/components/text-flipping-board-demo.tsx
frontend/components/ucl/ucl-bracket.tsx
frontend/components/ucl/ucl-key-events.tsx
frontend/components/ucl/ucl-lineup.tsx
frontend/components/ucl/ucl-match-card.tsx
frontend/components/ucl/ucl-match-header.tsx
frontend/components/ucl/ucl-momentum-chart.tsx
frontend/components/ucl/ucl-player-ratings.tsx
frontend/components/ucl/ucl-shot-map.tsx
frontend/components/ucl/ucl-team-stats.tsx
frontend/components/ucl/ucl-xg-curve.tsx
frontend/components/ui/animated-theme-toggler.tsx
frontend/components/ui/custom-cursor.tsx
frontend/components/ui/local-time.tsx
frontend/components/ui/overlay-panel.tsx
frontend/components/ui/pinch-zoom.tsx
frontend/components/ui/ripple-button.tsx
frontend/components/ui/scroll-fade.tsx
frontend/components/ui/share-button.tsx
frontend/components/ui/shareable.tsx
frontend/components/ui/shared-card-arrival.tsx
frontend/components/ui/skeleton.tsx
frontend/components/ui/text-flipping-board.tsx
frontend/components/ui/use-media-query.ts
frontend/components/wc/bracket-teaser.tsx
frontend/components/wc/bracket/bracket-canvas.tsx
frontend/components/wc/bracket/connector-layer.tsx
frontend/components/wc/bracket/group-card.tsx
frontend/components/wc/bracket/groups-block.tsx
frontend/components/wc/bracket/hint.tsx
frontend/components/wc/bracket/knockout-column.tsx
frontend/components/wc/bracket/match-node.tsx
frontend/components/wc/bracket/tournament-bracket.tsx
frontend/components/wc/bracket/zoom-scrubber.tsx
frontend/components/wc/group-card.tsx
frontend/components/wc/group-fixtures.tsx
frontend/components/wc/group-standings-table.tsx
frontend/components/wc/groups-grid.tsx
frontend/components/wc/kickoff-time.tsx
frontend/components/wc/leaderboard-match-select.tsx
frontend/components/wc/nation-card.tsx
frontend/components/wc/nation-row.tsx
frontend/components/wc/player-age.tsx
frontend/components/wc/teams-grid.tsx
frontend/components/wc/wc-champion-celebration.tsx
frontend/components/wc/wc-coming-soon.tsx
frontend/components/wc/wc-compare-button.tsx
frontend/components/wc/wc-countdown.tsx
frontend/components/wc/wc-featured-match.tsx
frontend/components/wc/wc-fixtures-strip.tsx
frontend/components/wc/wc-fixtures-ticker.tsx
frontend/components/wc/wc-group-team-of-the-group.tsx
frontend/components/wc/wc-hero-ticker.tsx
frontend/components/wc/wc-hero.tsx
frontend/components/wc/wc-history-comparison.tsx
frontend/components/wc/wc-last-dance.tsx
frontend/components/wc/wc-live-ball.tsx
frontend/components/wc/wc-live-region.tsx
frontend/components/wc/wc-maps-placeholder.tsx
frontend/components/wc/wc-match-analysis.tsx
frontend/components/wc/wc-match-header.tsx
frontend/components/wc/wc-match-highlights.tsx
frontend/components/wc/wc-match-odds.tsx
frontend/components/wc/wc-match-recap.tsx
frontend/components/wc/wc-matchday-heroes.tsx
frontend/components/wc/wc-player-badges.tsx
frontend/components/wc/wc-player-grades.tsx
frontend/components/wc/wc-player-header.tsx
frontend/components/wc/wc-player-journey.tsx
frontend/components/wc/wc-player-maps.tsx
frontend/components/wc/wc-player-radar.tsx
frontend/components/wc/wc-player-scatter.tsx
frontend/components/wc/wc-players-to-watch.tsx
frontend/components/wc/wc-predict-promo.tsx
frontend/components/wc/wc-prematch-lineups.tsx
frontend/components/wc/wc-prematch-stakes.tsx
frontend/components/wc/wc-prose-block.tsx
frontend/components/wc/wc-road-to-here.tsx
frontend/components/wc/wc-season-form.tsx
frontend/components/wc/wc-season-totals.tsx
frontend/components/wc/wc-shell.tsx
frontend/components/wc/wc-squad.tsx
frontend/components/wc/wc-standout-grades-client.tsx
frontend/components/wc/wc-standout-grades.tsx
frontend/components/wc/wc-stat-insight-tile.tsx
frontend/components/wc/wc-tabs.tsx
frontend/components/wc/wc-tactical-breakdown.tsx
frontend/components/wc/wc-team-analytics.tsx
frontend/components/wc/wc-team-group.tsx
frontend/components/wc/wc-team-header.tsx
frontend/components/wc/wc-team-history.tsx
frontend/components/wc/wc-team-lineups.tsx
frontend/components/wc/wc-team-media.tsx
frontend/components/wc/wc-top-scorers.tsx
frontend/components/wc/wc-tournament-pulse.tsx
frontend/components/wc/wc-tournament-stats-client.tsx
frontend/components/wc/wc-tournament-stats.tsx
frontend/components/wc/wc-trophy-cabinet.tsx
frontend/components/wc/wc-trophy-list.tsx
frontend/components/wc/win-badge.tsx
frontend/eslint.config.mjs
frontend/frontend.md
frontend/lib/actions/build-actuals.ts
frontend/lib/actions/build-whoscored-actuals.ts
frontend/lib/actions/fantasy.ts
frontend/lib/actions/fpl-dossier.ts
frontend/lib/actions/fpl-replacements.ts
frontend/lib/actions/predictions.ts
frontend/lib/actions/profile.ts
frontend/lib/actions/release-results.ts
frontend/lib/actions/score-match.ts
frontend/lib/auth/dal.ts
frontend/lib/auth/is-admin.ts
frontend/lib/auth/site-url.ts
frontend/lib/bot-guard.ts
frontend/lib/constants/colors.ts
frontend/lib/constants/leagues.ts
frontend/lib/constants/nav.ts
frontend/lib/constants/percentiles.ts
frontend/lib/constants/search-suggestions.ts
frontend/lib/constants/wc/groups.json
frontend/lib/constants/wc/index.ts
frontend/lib/feed/builder.ts
frontend/lib/fpl/client.ts
frontend/lib/fpl/endpoints.ts
frontend/lib/fpl/index.ts
frontend/lib/fpl/services/events.ts
frontend/lib/fpl/services/live.ts
frontend/lib/fpl/services/manager.ts
frontend/lib/fpl/services/picks.ts
frontend/lib/fpl/types.ts
frontend/lib/home/hub-chrome.tsx
frontend/lib/home/hub-route.tsx
frontend/lib/login-prompt/rules.ts
frontend/lib/og/frame.tsx
frontend/lib/queries/compare.ts
frontend/lib/queries/competitions.ts
frontend/lib/queries/fantasy-showcase.ts
frontend/lib/queries/fpl-compare.ts
frontend/lib/queries/fpl-profile.ts
frontend/lib/queries/fpl-team.ts
frontend/lib/queries/fpl.ts
frontend/lib/queries/grades.ts
frontend/lib/queries/landing.ts
frontend/lib/queries/match.ts
frontend/lib/queries/media.ts
frontend/lib/queries/percentiles.ts
frontend/lib/queries/player.ts
frontend/lib/queries/predictions.ts
frontend/lib/queries/safe-cache.ts
frontend/lib/queries/search-suggestions.ts
frontend/lib/queries/search.ts
frontend/lib/queries/team.ts
frontend/lib/queries/ucl.ts
frontend/lib/queries/wc/compare-input.ts
frontend/lib/queries/wc/compare.ts
frontend/lib/queries/wc/grades.ts
frontend/lib/queries/wc/groups.ts
frontend/lib/queries/wc/landing.ts
frontend/lib/queries/wc/match-analysis.ts
frontend/lib/queries/wc/matches.ts
frontend/lib/queries/wc/media.ts
frontend/lib/queries/wc/player-analysis.ts
frontend/lib/queries/wc/players.ts
frontend/lib/queries/wc/prematch.ts
frontend/lib/queries/wc/scatter.ts
frontend/lib/queries/wc/search.ts
frontend/lib/queries/wc/team-analysis.ts
frontend/lib/queries/wc/teams.ts
frontend/lib/scoring/bsd-adapter.ts
frontend/lib/scoring/bsd-transform.ts
frontend/lib/scoring/index.ts
frontend/lib/supabase/admin.ts
frontend/lib/supabase/client.ts
frontend/lib/supabase/middleware.ts
frontend/lib/supabase/server.ts
frontend/lib/use-polled-json.ts
frontend/lib/utils.ts
frontend/lib/utils/card-rotation.ts
frontend/lib/utils/compare-colours.ts
frontend/lib/utils/compare-stats.ts
frontend/lib/utils/fpl-fixtures.ts
frontend/lib/utils/fpl-replacements.ts
frontend/lib/utils/fpl-stats.ts
frontend/lib/utils/grades-club.ts
frontend/lib/utils/match-colors.ts
frontend/lib/utils/match-label.ts
frontend/lib/utils/match-result.ts
frontend/lib/utils/momentum-buckets.ts
frontend/lib/utils/player-bio.ts
frontend/lib/utils/player-match-series.ts
frontend/lib/utils/position.ts
frontend/lib/utils/radar-axes.ts
frontend/lib/utils/share.ts
frontend/lib/utils/shot-map-view.ts
frontend/lib/utils/shot-map.ts
frontend/lib/utils/stats.ts
frontend/lib/utils/team-badge.ts
frontend/lib/utils/team-name.ts
frontend/lib/utils/ucl-colours.ts
frontend/lib/utils/wc/bracket.ts
frontend/lib/utils/wc/grades.ts
frontend/lib/utils/wc/radar-axes.ts
frontend/lib/wc/bracket/layout.ts
frontend/lib/wc/bracket/tournament.ts
frontend/lib/wc/bracket/types.ts
frontend/lib/wc/lineup-layout.ts
frontend/next.config.ts
frontend/package-lock.json
frontend/package.json
frontend/postcss.config.mjs
frontend/proxy.ts
frontend/public/2026_FIFA_World_Cup.svg
frontend/public/ads.txt
frontend/public/apple-icon.jpeg
frontend/public/fs-league-switch-loader-dark_20261010112741.gif
frontend/public/icon-192.png
frontend/public/icon.jpeg
frontend/public/icon.png
frontend/public/icons/away.svg
frontend/public/icons/home.svg
frontend/public/league-switch-loader.json
frontend/public/leagues/Bundesliga.svg
frontend/public/leagues/La_liga.svg
frontend/public/leagues/Ligue_1.svg
frontend/public/leagues/Ligue_1_white.svg
frontend/public/leagues/Premier_League.svg
frontend/public/leagues/SerieA.svg
frontend/public/llms.txt
frontend/public/logo-light.png
frontend/public/logo.png
frontend/public/manifest.json
frontend/public/sw.js
frontend/public/wc-trophy.svg
frontend/tsconfig.json
frontend/types/feed.ts
frontend/types/match.ts
frontend/types/media.ts
frontend/types/player.ts
frontend/types/prediction.ts
frontend/types/team.ts
frontend/types/ucl.ts
frontend/types/wc/index.ts
frontend/vercel.json
frontend/visualization.md
login-art-preview/slide-1.html
login-art-preview/slide-2.html
login-art-preview/slide-3.html
login-art-preview/slide-4.html
login-art-preview/slide-5.html
supabase/functions/ingest-trending-media/index.ts
supabase/functions/ingest-wc-trending-media/index.ts
supabase/migrations/0001_profiles_auth.sql
supabase/migrations/0002_prediction_core.sql
supabase/migrations/0003_harden_pg_functions.sql
supabase/migrations/0004_dimension_flanks.sql
supabase/migrations/0005_fix_entries_policy_shadowing.sql
supabase/migrations/0006_fix_leaderboard_fanout.sql
supabase/migrations/0007_profile_stats.sql
supabase/migrations/0008_wc_raw_bsd_lineups.sql
supabase/migrations/0009_wc_bsd_shots_natural_key.sql
supabase/migrations/0010_wc_flanks_actual.sql
supabase/migrations/0011_wc_formation_actual.sql
supabase/migrations/0012_wc_pass_links_actual.sql
supabase/migrations/0013_wc_webhook_events.sql
supabase/migrations/0014_wc_live_realtime.sql
supabase/migrations/0015_wc_raw_bsd_squads.sql
supabase/migrations/0016_read_policies_anon_and_authenticated.sql
supabase/migrations/0016_wc_homepage_rpcs.sql
supabase/migrations/0017_wc_match_analysis_rpcs.sql
supabase/migrations/0018_wc_match_analysis_rpcs_round2.sql
supabase/migrations/0019_wc_odds_detailed_json.sql
supabase/migrations/0020_wc_team_analytics_rpc.sql
supabase/migrations/0021_wc_team_analytics_press_foul.sql
supabase/migrations/0022_wc_media.sql
supabase/migrations/0023_pg_round_leaderboards.sql
supabase/migrations/0023_wc_live_events.sql
supabase/migrations/0024_wc_predict_lineup.sql
supabase/migrations/0025_wc_live_ball.sql
supabase/migrations/0025_wc_player_radar.sql
supabase/migrations/0026_wc_live_snapshots_penalties.sql
supabase/migrations/0026_wc_player_radar_pass_accuracy.sql
supabase/migrations/0027_wc_player_radar_grant_select.sql
supabase/migrations/0027_wc_postmatch_shootout_filter.sql
supabase/migrations/0028_wc_group_top_lineup.sql
supabase/migrations/0029_wc_hero_ticker.sql
supabase/migrations/0030_wc_player_radar_shrinkage.sql
supabase/migrations/0031_wc_predict_lineup_confirmed_only.sql
supabase/migrations/0032_wc_player_radar_apps_fix.sql
supabase/migrations/0033_wc_top_performers_last3.sql
supabase/migrations/0034_wc_top_performers_recency_and_totals.sql
supabase/migrations/0035_wc_top_performers_by_matchday.sql
supabase/migrations/0036_wc_top_performers_two_day_window.sql
supabase/migrations/0037_wc_fun_facts.sql
supabase/migrations/0038_wc_qf_facts.sql
supabase/migrations/0039_fuzzy_search.sql
supabase/migrations/0039_wc_top_performers_latest_match.sql
supabase/migrations/0040_wc_team_ppda.sql
supabase/migrations/0041_wc_player_scatter_pressing.sql
supabase/migrations/0042_wc_player_radar_high_press.sql
supabase/migrations/0043_wc_match_recap.sql
supabase/migrations/0044_competition_dimension.sql
supabase/migrations/0045_matches_competition_fk.sql
supabase/migrations/0046_raw_profiles_season_competition_key.sql
supabase/migrations/0047_events_competition_denorm.sql
supabase/migrations/0048_position_bucket.sql
supabase/migrations/0049_competition_presentation.sql
supabase/migrations/0050_club_player_radar_grades.sql
supabase/migrations/0051_tm_raw_season_stamps.sql
supabase/migrations/0052_get_competitions_security_definer.sql
supabase/migrations/0052b_player_radar_position_median.sql
supabase/migrations/0053_player_role_pools.sql
supabase/migrations/0054_refresh_role_radar.sql
supabase/migrations/0055_derive_display_season.sql
supabase/migrations/0056_display_matches_view.sql
supabase/migrations/0057_scope_fixtures_results.sql
supabase/migrations/0058_scope_league_standings.sql
supabase/migrations/0058b_drop_standings_zero_arg.sql
supabase/migrations/0059_scope_team_form_table.sql
supabase/migrations/0060_scope_team_xg_table.sql
supabase/migrations/0061_display_profile_views.sql
supabase/migrations/0062_repoint_profile_readers.sql
supabase/migrations/0063_fix_arsenal_tm_alias.sql
supabase/migrations/0064_fix_team_external_tm_ids.sql
supabase/migrations/0065_prune_stale_team_participation.sql
supabase/migrations/0066_scope_leaderboards_to_competition.sql
supabase/migrations/0067_scope_gameweek_leaders.sql
supabase/migrations/0068_tm_contract_expiry.sql
supabase/migrations/0069_player_by_slug_contract.sql
supabase/migrations/0070_get_player_role_grade.sql
supabase/migrations/0071_grade_min_minutes.sql
supabase/migrations/0072_understat_matches_competition.sql
supabase/migrations/0073_repair_mislabelled_laliga_matches.sql
supabase/migrations/0074_merge_duplicate_laliga_matches.sql
supabase/migrations/0075_whoscored_match_scores.sql
supabase/migrations/0076_whoscored_own_goal_flag.sql
supabase/migrations/0077_merge_duplicate_players.sql
supabase/migrations/0078_backfill_whoscored_scores.sql
supabase/migrations/0079_match_external_ids_anon_read.sql
supabase/migrations/0079_team_provider_aliases.sql
supabase/migrations/0080_team_analytics_cache_rls.sql
supabase/migrations/0081_backfill_current_team_id.sql
supabase/migrations/0082_wc_team_analytics_cache.sql
supabase/migrations/0083_scope_ws_profiles_by_competition.sql
supabase/migrations/0084_kickoff_utc.sql
supabase/migrations/0085_kickoff_utc_rpcs.sql
supabase/migrations/0086_kickoff_utc_remaining_rpcs.sql
supabase/migrations/0087_player_season_scope.sql
supabase/migrations/0088_scope_player_event_rpcs.sql
supabase/migrations/0089_scope_player_shots_and_appearances.sql
supabase/migrations/0090_scope_goalkeeper_match_stats.sql
supabase/migrations/0091_scope_player_event_stats.sql
supabase/migrations/0092_team_season_scope.sql
supabase/migrations/0093_scope_team_position_and_matches.sql
supabase/migrations/0094_team_analytics_cache_schema.sql
supabase/migrations/0095_scope_team_analytics_and_formation.sql
supabase/migrations/0096_scope_scatter_dribbles.sql
supabase/migrations/0097_scope_matches_by_month.sql
supabase/migrations/0099_ws_player_ids_with_events.sql
supabase/migrations/0100_scope_team_comparison_tables.sql
supabase/migrations/0101_laliga_whoscored_aliases.sql
supabase/migrations/0102_player_season_stats.sql
supabase/migrations/0103_relegated_clubs_league.sql
supabase/migrations/0104_scatter_one_row_per_player.sql
supabase/migrations/0105_remove_misresolved_player_ids.sql
supabase/migrations/0106_fpl_foundation.sql
supabase/migrations/0106_profiles_fpl_manager_id.sql
supabase/migrations/0107_fpl_daily_series_and_lookups.sql
supabase/migrations/0108_fpl_element_history.sql
supabase/migrations/0109_fpl_read_layer.sql
supabase/migrations/0110_fpl_player_pool.sql
supabase/migrations/0111_ws_profiles_bio_attempted_at.sql
supabase/migrations/0112_laliga_whoscored_real_team_names.sql
supabase/migrations/0113_one_percentile_threshold.sql
supabase/migrations/0114_unmap_alberto_risco_from_isco.sql
supabase/migrations/0115_adaptive_percentile_floor.sql
supabase/migrations/0116_player_seasons_carry_club.sql
supabase/migrations/0117_fpl_squad_reads.sql
supabase/migrations/0118_fpl_squad_team_code.sql
supabase/migrations/0119_fpl_squad_team_colour.sql
supabase/migrations/0120_fpl_element_ict_and_scoring.sql
supabase/migrations/0120_percentile_floor_cache.sql
supabase/migrations/0121_fpl_replacement_candidates.sql
supabase/migrations/0121_split_cache_refresh.sql
supabase/migrations/0122_grade_pool_slugs_hyphenated.sql
supabase/migrations/0123_merge_duplicate_canonical_players.sql
supabase/migrations/0124_drop_uncorroborated_resolver_aliases.sql
supabase/migrations/0124_fpl_replacement_candidates_paged.sql
supabase/migrations/0125_events_comp_season_type_index.sql
supabase/migrations/0126_scorers_scatter_direct_season_join.sql
supabase/migrations/0127_team_analytics_cache_no_ttl.sql
supabase/migrations/0128_get_team_badges.sql
supabase/migrations/0129_fpl_compare_lookups.sql
supabase/migrations/0130_fpl_player_gw_history.sql
supabase/migrations/0131_anon_statement_timeout_8s.sql
supabase/migrations/0132_materialize_player_scope_cte.sql
supabase/migrations/0133_fpl_defcon_and_past_seasons.sql
supabase/migrations/0133_pass_receiver_column.sql
supabase/migrations/0134_get_player_passes_receiver.sql
supabase/migrations/0135_search_recents.sql
supabase/migrations/0135_team_fixture_details.sql
supabase/migrations/0136_league_position_history.sql
supabase/migrations/0137_team_pressing_zones.sql
supabase/migrations/0138_drop_duplicate_whoscored_aliases.sql
supabase/migrations/0139_team_goal_timeline.sql
supabase/migrations/0140_team_chance_creation.sql
supabase/migrations/0141_league_pressing_board.sql
supabase/migrations/0142_foul_board_and_ppda_fix.sql
supabase/migrations/0143_lock_down_public_key.sql
supabase/migrations/0144_gameweek_leaders_true_gameweek.sql
supabase/migrations/0145_ws_events_resume_index.sql
supabase/migrations/0146_key_events_own_goal_detection.sql
supabase/migrations/0147_fixtures_return_team_ids.sql
supabase/migrations/0148_unmapped_player_names.sql
supabase/migrations/0149_key_events_staff_cards.sql
supabase/migrations/0150_fpl_season_key.sql
supabase/migrations/0150_service_role_statement_timeout.sql
supabase/migrations/0151_fpl_manager_dataset.sql
supabase/migrations/0152_fpl_manager_dataset_lock_down.sql
supabase/migrations/0153_profiles_pwa_installed.sql
```

## Appendix J — Review limitations and final reconciliation

- Every numbered PR #1–#245 is represented exactly once in Appendix B.
- GitHub status evidence: 241 merged; four closed without merge. Empty, overlapping, superseded, and historical-only entries are not counted as separate active features.
- Selected implementation revision: `2aeca73c67948dd832c51ab3e027469747d43c22`.
- Source inventory: 850 tracked files, 923 reachable commits, 168 migration files, 79 Python modules, 33 page files, 34 query modules, 311 component files, nine workflow files, and 71 backend test-function definitions.
- Historical commit subjects reveal implementation intent; they are not independent verification of the claims made by their authors.
- No user data was exported from the application database. Only aggregate telemetry and source/history metadata were used.
- No application code, database, deployment, subscription, or firewall configuration was changed.
- No full fresh test suite/build or end-to-end browser audit was completed; pytest was absent.
- The retained November 15 telemetry remains a separate measurement window from the November 8 implementation cutoff.
- The report corrects earlier availability overstatements concerning World Cup routes, the manual theme toggle, and installed-only BotID.
- Absolute completeness cannot be certified for work outside accessible GitHub/source/Vercel evidence.

*End of expanded historical report.*
