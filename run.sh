#!/usr/bin/env bash
# Microsoft 365 Sentinel & Outage Pulse Launcher

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

echo "=========================================================="
echo " Starting Microsoft Outage Sentinel & Health Pulse"
echo "=========================================================="

PORT=8765

# Check if port is in use
if lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "⚠️ Port $PORT is already in use. Reusing existing instance or killing..."
    kill $(lsof -t -i:$PORT) 2>/dev/null
    sleep 1
fi

echo "🚀 Starting server at http://localhost:$PORT..."
# Open browser after a brief delay
(sleep 1.2 && open "http://localhost:$PORT") &

python3 "$DIR/server.py"
