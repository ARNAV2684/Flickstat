# Live relay container. BUILD CONTEXT = backend/  (not this folder):
#   docker build -f wc/deploy/Dockerfile -t flickstat-relay .
#
# Runs the BSD WebSocket relay in always-on --watch mode. Multi-arch (works on
# Oracle's free ARM Ampere VMs and x86 alike — python:slim is multi-arch).
FROM python:3.12-slim

WORKDIR /app
ENV PYTHONUNBUFFERED=1

# deps first (layer cache)
COPY wc/deploy/requirements-relay.txt .
RUN pip install --no-cache-dir -r requirements-relay.txt

# only what the relay imports: config + db + utils + the wc package
COPY config/ ./config/
COPY db/ ./db/
COPY utils/ ./utils/
COPY wc/ ./wc/

# env (SUPABASE_URL, SUPABASE_KEY, BSD_API_TOKEN) injected at run time via
# --env-file or -e; dotenv also picks up a mounted .env if present.
CMD ["python", "-m", "wc.scripts.live_relay", "--watch"]
