-- FPL price changes page (/fantasy/fpl-price-changes): reads + watchlist.
--
-- FPL publishes its own price predictor on every element. The nightly ingest
-- has been keeping it in raw_fpl_elements.raw_json since the fields appeared;
-- nothing read it until now.
--
--   price_change_percent       progress to the next change, signed: -98 is a
--                              player close to a FALL. About +/-100 moves him.
--   price_change_projections   [{offset, projected_percent, likelihood}], one
--                              per upcoming update. Element 0 is the next one
--                              and is the only one the page uses.
--   price_change_locked_until  set while FPL will not move his price
--
-- THE NIGHTLY COPY IS THE FALLBACK, NOT THE SOURCE. The predictor moves all
-- day and this is taken once, so the page reads it live from FPL and lays it
-- over these rows. What only we have is identity: photo, badge, slug.


-- ─── Price board ────────────────────────────────────────────────────────────
-- One row per player in the latest ingest. The scraped_at filter drops players
-- FPL no longer serves: raw_fpl_elements is never deleted from, so a departed
-- player would otherwise sit here with last season's numbers.
create or replace function public.get_fpl_price_board()
returns table (
  fpl_code bigint, slug text, player_name text, web_name text, photo_url text,
  club text, club_short text, badge_url text, position_short text,
  price numeric, ownership numeric, status text, cost_change_event integer,
  change_percent numeric, change_likelihood integer, locked_until timestamptz
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select e.fpl_code,
         replace(p.normalized_name, ' ', '-'),
         p.name, e.web_name, p.photo_url,
         t.name, t.short_name, tm.badge_url,
         et.singular_name_short,
         (e.now_cost / 10.0)::numeric(4,1),
         e.selected_by_percent, e.status, e.cost_change_event,
         nullif(e.raw_json ->> 'price_change_percent', '')::numeric,
         (e.raw_json -> 'price_change_projections' -> 0 ->> 'likelihood')::integer,
         nullif(e.raw_json ->> 'price_change_locked_until', '')::timestamptz
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  left join team_external_ids tx
    on tx.provider = 'fpl' and tx.external_id = e.fpl_team_code::text
  left join teams tm on tm.lens_team_id = tx.lens_team_id
  where e.scraped_at > (select max(scraped_at) from raw_fpl_elements) - interval '1 hour'
  order by e.fpl_code;
$$;


-- ─── Price clock ────────────────────────────────────────────────────────────
-- When FPL last recalculated the predictor as of our copy, and the update
-- times it had announced. Both live in bootstrap-static's game_config.
create or replace function public.get_fpl_price_clock()
returns table (updated_at timestamptz, deadlines jsonb)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select nullif(g.raw_json #>> '{game_config,status,price_change_last_updated}', '')::timestamptz,
         coalesce(g.raw_json #> '{game_config,settings,price_change_deadlines}', '[]'::jsonb)
  from fpl_game_daily g
  order by g.snapshot_date desc
  limit 1;
$$;

grant execute on function public.get_fpl_price_board() to anon, authenticated;
grant execute on function public.get_fpl_price_clock() to anon, authenticated;


-- ─── Watchlist ──────────────────────────────────────────────────────────────
-- Players a signed-in user has starred, in their squad or not.
--
-- KEYED ON fpl_code, the stable Opta id, never the season-scoped element id,
-- which would silently point every star at a different player next August.
--
-- THE FOREIGN KEY breaks the raw layer's no-FK convention on purpose. This
-- table is written by users, and without it a scripted caller could fill it
-- with made-up codes. With it, one user can hold at most one row per real
-- player. The ingest only ever upserts raw_fpl_elements, so it never trips.
create table if not exists public.fpl_watchlist (
  user_id     uuid        not null references auth.users(id) on delete cascade,
  fpl_code    bigint      not null references public.raw_fpl_elements(fpl_code) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, fpl_code)
);

comment on table public.fpl_watchlist is
  'FPL players starred by a signed-in user on /fantasy/fpl-price-changes. Private to the owner.';

-- For the cascade from raw_fpl_elements; the primary key leads with user_id.
create index if not exists idx_fpl_watchlist_code on public.fpl_watchlist (fpl_code);

alter table public.fpl_watchlist enable row level security;

drop policy if exists "fpl watchlist select own" on public.fpl_watchlist;
create policy "fpl watchlist select own"
  on public.fpl_watchlist for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "fpl watchlist insert own" on public.fpl_watchlist;
create policy "fpl watchlist insert own"
  on public.fpl_watchlist for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "fpl watchlist delete own" on public.fpl_watchlist;
create policy "fpl watchlist delete own"
  on public.fpl_watchlist for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- No UPDATE: a star is there or it is not.
revoke all on public.fpl_watchlist from anon, authenticated;
grant select, insert, delete on public.fpl_watchlist to authenticated;
