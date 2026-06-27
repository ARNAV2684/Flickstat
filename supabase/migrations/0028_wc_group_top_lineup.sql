create or replace function public.get_wc_group_top_lineup(p_group_label text)
returns table(
  lens_wc_player_id   uuid,
  full_name           text,
  normalized_name     text,
  player_position     text,
  country_name        text,
  badge_url           text,
  colour_primary      text,
  rating              numeric,
  matches_played      bigint,
  pos_category        text
)
language sql stable security invoker set search_path = '' as $$
with player_ratings as (
  select 
    p.lens_wc_player_id,
    p.full_name,
    p.normalized_name,
    p.position,
    t.country_name,
    t.badge_url,
    t.colour_primary,
    coalesce(avg(s.rating), ws.overall_rating_ws::numeric) as rating,
    count(s.rating) as matches_played,
    case 
      when p.position = 'Goalkeeper' then 'GK'
      when p.position like '%Back%' then 'DEF'
      when p.position like '%Midfield%' or p.position like '%Winger%' then 'MID'
      else 'FWD'
    end as pos_category
  from public.wc_players p
  join public.wc_teams t on p.lens_wc_team_id = t.lens_wc_team_id
  join public.wc_groups g on t.wc_group_id = g.wc_group_id
  -- Live ratings
  left join public.wc_player_external_ids ex_bsd on p.lens_wc_player_id = ex_bsd.lens_wc_player_id and ex_bsd.provider = 'bsd'
  left join public.wc_raw_bsd_player_stats s on ex_bsd.external_id = s.bsd_player_id::text
  -- Pre-tournament ratings
  left join public.wc_player_external_ids ex_ws on p.lens_wc_player_id = ex_ws.lens_wc_player_id and ex_ws.provider = 'whoscored'
  left join public.wc_raw_whoscored_player_profiles ws on ex_ws.external_id = ws.player_id_ws
  where g.group_label = p_group_label
  group by p.lens_wc_player_id, p.full_name, p.normalized_name, p.position, t.country_name, t.badge_url, t.colour_primary, ws.overall_rating_ws
),
ranked_players as (
  select *,
    row_number() over (partition by pos_category order by rating desc nulls last) as rank
  from player_ratings
)
select 
  lens_wc_player_id,
  full_name,
  normalized_name,
  position as player_position,
  country_name,
  badge_url,
  colour_primary,
  rating,
  matches_played,
  pos_category
from ranked_players
where (pos_category = 'GK' and rank <= 1)
   or (pos_category = 'DEF' and rank <= 4)
   or (pos_category = 'MID' and rank <= 4)
   or (pos_category = 'FWD' and rank <= 2)
order by 
  case pos_category
    when 'GK' then 1
    when 'DEF' then 2
    when 'MID' then 3
    when 'FWD' then 4
  end,
  rating desc nulls last;
$$;

grant execute on function public.get_wc_group_top_lineup(text) to anon, authenticated, service_role;
