-- Detailed per-bookmaker / multi-market odds blob, additive alongside the
-- existing consensus odds_json. Written by the BSD scraper (the rich
-- odds/?event_id= feed); the live relay keeps writing the consensus odds_json.
-- Nullable, so absent = the frontend falls back to the consensus view (no
-- regression). Holds derived consensus + best price + movement per outcome
-- across 1X2, Double Chance, Draw No Bet, Over/Under, BTTS, and corners.
alter table public.wc_odds_snapshots
  add column if not exists odds_detailed_json jsonb;