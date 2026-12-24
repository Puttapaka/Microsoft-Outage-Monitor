#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
port="${PORT:-8000}"
url="http://127.0.0.1:$port"
if curl -fsS --max-time 2 "$url/api/status" 2>/dev/null | grep -q '"simulation"'; then
  echo "Sentinel is running at $url"
  if [[ "${OPEN_BROWSER:-1}" == 1 && "$OSTYPE" == darwin* ]]; then open "$url"; fi
  exit 0
fi
if [[ ! -x .venv/bin/python ]]; then python3 -m venv .venv; fi
if ! cmp -s backend/requirements.txt .venv/installed.txt; then
  .venv/bin/python -m pip install -r backend/requirements.txt
  cp backend/requirements.txt .venv/installed.txt
fi
(
  cd frontend
  if ! cmp -s package-lock.json node_modules/.installed; then
    npm ci
    cp package-lock.json node_modules/.installed
  fi
  if [[ ! -f dist/index.html ]] || [[ -n "$(find src index.html vite.config.js package-lock.json -newer dist/index.html -print -quit)" ]]; then
    npm run build
  fi
)
if [[ "${OPEN_BROWSER:-1}" == 1 && "$OSTYPE" == darwin* ]]; then
  (for attempt in {1..30}; do
    if curl -fsS "$url/api/status" >/dev/null 2>&1; then open "$url"; break; fi
    sleep 1
  done) &
fi
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port "$port" --no-access-log
