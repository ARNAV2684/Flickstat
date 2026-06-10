-- Enable Supabase Realtime on the live tables so the match page's live region
-- gets pushed updates as the relay upserts frames (no polling). Anon SELECT
-- policies already exist; Realtime respects RLS, so anon clients only receive
-- rows they're allowed to read.
alter publication supabase_realtime add table public.wc_live_snapshots;
alter publication supabase_realtime add table public.wc_odds_snapshots;
