#!/usr/bin/env bash
# Trap termination signals to clean up child processes
trap 'kill $(jobs -p) 2>/dev/null; exit 0' SIGTERM SIGINT EXIT

echo "https://replayx.duckdns.org" > /home/ubuntu/ascii-platformer/public_url.txt
echo ">>> LIVE_PERMANENT_URL: https://replayx.duckdns.org"

# Start Dynamic Nexus Python Server
exec python3 /home/ubuntu/ascii-platformer/server.py 8080
