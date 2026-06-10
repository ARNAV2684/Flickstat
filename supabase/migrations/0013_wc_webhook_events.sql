-- Durable inbox for BSD webhook deliveries (live odds + key match events).
-- Capture-first design: every delivery lands here RAW, before any parsing. The
-- A2 processor later promotes rows whose bsd_event_id is one of our 104 WC
-- matches into wc_live_snapshots / wc_odds_snapshots — so non-WC deliveries
-- (e.g. a friendly used for testing) are captured for inspection but NEVER
-- pollute the canonical live tables.
--
-- Also serves as the idempotency + replay log every webhook integration needs.

create table if not exists public.wc_webhook_events (
  id            bigint generated always as identity primary key,
  received_at   timestamptz not null default now(),
  source        text not null default 'bsd',
  -- best-effort fields parsed from the payload (nullable until we know the shape)
  event_kind    text,            -- 'odds' | 'incident' | 'score' | ... (provider's type)
  bsd_event_id  bigint,          -- the BSD match/event id, if present
  -- provider's own delivery id, for dedupe across redeliveries
  delivery_id   text,
  payload       jsonb not null,  -- the full raw body
  headers       jsonb,           -- selected request headers (debugging)
  -- processing state (A2 drains the inbox)
  processed     boolean not null default false,
  processed_at  timestamptz,
  process_note  text
);

create index if not exists idx_wc_webhook_events_unprocessed
  on public.wc_webhook_events (received_at) where not processed;
create index if not exists idx_wc_webhook_events_bsd_event
  on public.wc_webhook_events (bsd_event_id);
-- Dedupe guard: a provider delivery id should only ever be stored once.
create unique index if not exists uq_wc_webhook_events_delivery
  on public.wc_webhook_events (source, delivery_id) where delivery_id is not null;

-- RLS: internal log. Enable RLS and add NO anon/authenticated policy, so only
-- the service role (which bypasses RLS) can read or write it. Unlike the
-- display wc_ tables, this raw inbox is never read by the public site.
alter table public.wc_webhook_events enable row level security;
