-- Clean starting XI for the prediction pass-connections input.
-- BSD stores each player under TWO id-spaces in wc_raw_bsd_lineups (see PR #96):
-- the squad/stats id (also in wc_raw_bsd_squads, links to stats/shots) and a
-- separate lineup-feed id. The squad/stats id-space is the AUTHORITATIVE XI
-- (exactly 11/side, correct formation); the lineup-feed set is noisier. We keep
-- BOTH in the table (other readers need the lineup id via .in()), and here just
-- SELECT the squad/stats-space rows, resolving each to its CANONICAL full name
-- (so the displayed/predicted names match the pass-links scoring actuals, which
-- also key on wc_players.full_name).
create or replace function public.get_wc_predict_lineup(p_event_id bigint)
returns table(
  is_home       boolean,
  lineup_index  int,
  jersey        int,
  pos           text,
  formation     text,
  player_id     text,
  name          text
)
language sql stable security invoker set search_path = '' as $$
  select
    l.is_home,
    l.lineup_index,
    nullif(l.jersey_number, '')::int as jersey,
    l.position as pos,
    l.formation,
    coalesce(p.lens_wc_player_id::text, l.bsd_player_id::text) as player_id,
    coalesce(p.full_name, l.name) as name
  from public.wc_raw_bsd_lineups l
  left join public.wc_player_external_ids x
    on x.provider = 'bsd' and x.external_id = l.bsd_player_id::text
  left join public.wc_players p
    on p.lens_wc_player_id = x.lens_wc_player_id
  where l.bsd_event_id = p_event_id
    and l.is_starter = true
    -- squad/stats id-space = the authoritative XI
    and exists (select 1 from public.wc_raw_bsd_squads s
                where s.bsd_player_id = l.bsd_player_id)
  order by l.is_home desc, l.lineup_index;
$$;

grant execute on function public.get_wc_predict_lineup(bigint) to anon, authenticated, service_role;
