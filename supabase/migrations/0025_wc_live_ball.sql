-- Live ball trajectory for in-play matches. The relay parses BSD's livedata WS
-- frames (~5s tick) — each carries a `coordinates` polyline of recent ball
-- positions + side/situation/commentary — and upserts the LATEST per match (one
-- row, overwritten each tick; no history, so it stays tiny). The match page's
-- live region reads it via Realtime to animate the ball on a pitch.
-- Service-role writes; public read (anon + authenticated, per migration 0016).
create table if not exists public.wc_live_ball (
    lens_wc_match_id  uuid primary key,
    bsd_event_id      bigint,
    coordinates       jsonb,        -- [{x,y}, ...] ball path for the latest tick
    side              text,         -- home | away | null (possession)
    situation         text,         -- safe | attack | dangerous_attack | goal | ...
    commentary        text,
    minute            int,
    updated_at        timestamptz not null default now()
);

alter table public.wc_live_ball enable row level security;

create policy "anon_read_wc_live_ball" on public.wc_live_ball
    for select to anon, authenticated using (true);

grant select on public.wc_live_ball to anon, authenticated;

alter publication supabase_realtime add table public.wc_live_ball;
