-- Original written match-recap copy for finished WC matches. Fixes an AdSense
-- "low value content" rejection — the match pages were pure stat/data
-- widgets with zero original prose. Nullable: only finished matches get one,
-- and only as each batch is written + reviewed (see project memory
-- wc-match-recap-data-sources for the batching process). The frontend must
-- not render a recap card, and must not show an ad unit, on matches where
-- this is still null.
alter table public.wc_matches add column if not exists recap text;

comment on column public.wc_matches.recap is
  'Original written recap for a finished match (3-5 paragraphs). Null until manually written for that match. Grounded in wc_live_events, wc_live_snapshots stats, wc_raw_bsd_shots and get_wc_match_flank_stats — not auto-generated from a template.';
