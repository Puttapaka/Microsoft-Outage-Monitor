#!/bin/bash
# Double-clickable macOS launcher for Microsoft Outage Sentinel

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

echo "=========================================================="
echo " 🚀 Microsoft Sentinel Outage Monitor Launcher"
echo "=========================================================="
echo ""

PORT=8765

# Free port if already running
if lsof -Pi :$PORT -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "Killing previous instance on port $PORT..."
    kill -9 $(lsof -t -i:$PORT) 2>/dev/null
    sleep 1
fi

echo "Opening dashboard in browser..."
(sleep 1.2 && open "http://localhost:$PORT") &

echo "Running server at http://localhost:$PORT"
echo "Press Ctrl+C in this window anytime to stop."
echo ""

python3 "$DIR/server.py"
