-- Penalty shootout tally for knockout matches decided on penalties. BSD puts the
-- shootout score in detail.penalty_shootout {home,away} (and a PEN period marker);
-- the relay's clock refresh writes it here so the live region can show the real
-- result, e.g. "1-1 (4-3 pens)" — otherwise a shootout shows only the level score.
alter table public.wc_live_snapshots
    add column if not exists penalty_home int,
    add column if not exists penalty_away int;
