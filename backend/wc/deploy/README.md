# WC live relay — deploy

Runs `wc/scripts/live_relay.py --watch` always-on: it re-discovers live WC
matches every 5 min, subscribes to BSD's WebSocket, and writes
`wc_live_snapshots` + `wc_odds_snapshots` (latest-only, gated to matches that
have a `bsd_event_id`). The match page reads those via Supabase Realtime. **No
per-match work** — start it once, it covers the whole tournament.

Needs 3 env vars (see `.env.relay.example`): `SUPABASE_URL`, `SUPABASE_KEY`
(service role), `BSD_API_TOKEN`.

---

## Option A — Oracle Cloud "Always Free" VM + systemd (recommended: free, always-on)

1. **Create the VM.** Oracle Cloud → Compute → Instances → Create. Pick an
   **Always Free eligible** shape: `VM.Standard.A1.Flex` (ARM Ampere, 1 OCPU /
   6 GB is plenty) or `VM.Standard.E2.1.Micro` (x86). Image: Ubuntu 22.04.
   - *If you hit "Out of host capacity"* (common for ARM): switch
     availability domain / region, or retry later. The x86 Micro is usually free.
   - Add your SSH key; allow the instance to have a public IP. No inbound ports
     needed (the relay only makes **outbound** connections).

2. **Provision** (SSH in as `ubuntu`):
   ```bash
   sudo apt update && sudo apt install -y python3-venv git
   sudo mkdir -p /opt/flickstat && sudo chown ubuntu:ubuntu /opt/flickstat
   cd /opt/flickstat
   git clone <repo-url> .            # or copy just backend/
   cd backend
   python3 -m venv venv
   ./venv/bin/pip install -r wc/deploy/requirements-relay.txt
   cp wc/deploy/.env.relay.example .env   # then edit .env with the real secrets
   ```

3. **Install the service:**
   ```bash
   sudo cp wc/deploy/live-relay.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now live-relay
   journalctl -u live-relay -f         # watch it discover/relay
   ```
   `Restart=always` brings it back after a crash or VM reboot.

## Option B — Docker (any host: Fly.io, a $5 VPS, etc.)

```bash
cd backend
docker build -f wc/deploy/Dockerfile -t flickstat-relay .
docker run -d --name relay --restart unless-stopped \
  --env-file wc/deploy/.env \
  flickstat-relay
docker logs -f relay
```

---

## Verify it's working

- Logs show `Loaded 72 WC matches with a bsd_event_id` then, when a match is
  live, `subscribed event_id=… (WC)` and periodic `frames {...}`.
- DB: `select bsd_event_id, home_score, away_score, minute, status from
  wc_live_snapshots order by updated_at desc;` updates during a live match.
- The match page `/worldcup/match/<n>` live region populates in real time.

## Notes
- **Knockouts**: re-run `python -m wc.scripts.sync_bsd_matches` once the bracket
  resolves so those `bsd_event_id`s get mapped; the relay (re-reading the map
  each cycle) then picks them up automatically.
- **10 concurrent matches** max per BSD socket — fine (WC rarely has >4 at once).
- Resource use is tiny (one idle WebSocket + periodic DB upserts) — well within
  any free tier.
