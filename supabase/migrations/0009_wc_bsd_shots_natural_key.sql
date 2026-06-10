-- wc_raw_bsd_shots: the unique key included bsd_api_id, which the scraper may
-- learn LATE (older API responses had it as `pid`; current uses `player_id`).
-- A second scrape that fills in bsd_api_id created a DIFFERENT composite key
-- (NULL ≠ number, even with NULLS NOT DISTINCT) → duplicate rows. Replace the
-- key with the natural shot identity that doesn't depend on bsd_api_id.

-- 1. Drop duplicate NULL-bsd_api_id rows where a populated counterpart exists.
delete from public.wc_raw_bsd_shots a
using public.wc_raw_bsd_shots b
where a.bsd_event_id = b.bsd_event_id
  and a.minute       = b.minute
  and a.is_home      is not distinct from b.is_home
  and a.pos_x        = b.pos_x
  and a.pos_y        = b.pos_y
  and a.bsd_api_id   is null
  and b.bsd_api_id   is not null;

-- 2. Swap the unique constraint to the natural identity.
alter table public.wc_raw_bsd_shots drop constraint if exists uq_wc_bsd_shots_natural;
alter table public.wc_raw_bsd_shots
  add constraint uq_wc_bsd_shots_natural
  unique nulls not distinct (bsd_event_id, minute, is_home, pos_x, pos_y);
