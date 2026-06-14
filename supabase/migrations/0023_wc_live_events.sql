-- Live match timeline (goals / cards / subs / VAR) for in-play matches.
-- The relay polls BSD's /events/{id}/incidents/ during a live match and
-- delete-then-inserts the current incident set per match (so a VAR-disallowed
-- goal self-corrects on the next poll). The match page's live region reads this
-- via Supabase Realtime to show goal scorers as the game unfolds.
-- Service-role writes; public read (anon + authenticated, per migration 0016).
create table if not exists public.wc_live_events (
    id                bigint generated always as identity primary key,
    lens_wc_match_id  uuid not null,
    bsd_event_id      bigint,
    type              text not null,        -- goal | card | substitution | var
    minute            int,
    added_time        int,
    is_home           boolean,
    player            text,                 -- scorer / booked player (display name)
    bsd_player_id     bigint,
    assist            text,
    card_type         text,                 -- yellow | red
    goal_type         text,                 -- regular | penalty | own
    player_in         text,
    player_out        text,
    bsd_player_in_id  bigint,
    bsd_player_out_id bigint,
    home_score        int,
    away_score        int,
    updated_at        timestamptz not null default now()
);

create index if not exists wc_live_events_match_idx
    on public.wc_live_events (lens_wc_match_id);

alter table public.wc_live_events enable row level security;

create policy "anon_read_wc_live_events" on public.wc_live_events
    for select to anon, authenticated using (true);

grant select on public.wc_live_events to anon, authenticated;

alter publication supabase_realtime add table public.wc_live_events;
