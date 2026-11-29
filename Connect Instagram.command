#!/bin/zsh
# Connect Instagram to PeakCut.
# Instagram only accepts an https address while you connect, so this opens a short-lived
# Cloudflare tunnel, restarts PeakCut on that address, waits while you connect, then closes
# the tunnel and starts PeakCut normally again. Nothing stays open to the internet afterwards.

eval "$(/opt/homebrew/bin/brew shellenv)"
cd "$(dirname "$0")"
LOG="$PWD/tunnel.log"

stop_peakcut() {
  for p in $(lsof -tiTCP:8765 -sTCP:LISTEN 2>/dev/null); do kill $p 2>/dev/null; done
  sleep 2
}
cleanup() {
  [ -n "$TUNNEL" ] && kill $TUNNEL 2>/dev/null
  [ -n "$SERVER" ] && kill $SERVER 2>/dev/null
}
trap cleanup EXIT INT TERM HUP

echo "\n  1/3  Stopping PeakCut for a moment..."
stop_peakcut

echo "  2/3  Opening a temporary https tunnel..."
nohup cloudflared tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:8765 >"$LOG" 2>&1 &
TUNNEL=$!
URL=""
for i in {1..40}; do
  URL=$(grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOG" | head -1)
  [ -n "$URL" ] && break
  sleep 1
done
if [ -z "$URL" ]; then
  echo "  Could not open the tunnel. Check your internet and try again."; read -k1; exit 1
fi
HOST=${URL#https://}
for i in {1..40}; do   # wait until the tunnel is really connected
  grep -q "Registered tunnel connection" "$LOG" && IP=$(dig +short @1.1.1.1 "$HOST" | head -1) && [ -n "$IP" ] && break
  sleep 2
done

echo "  3/3  Starting PeakCut on the https address..."
PEAKCUT_PUBLIC_URL="$URL" .venv/bin/python -m studio.server >/dev/null 2>&1 &
SERVER=$!
sleep 5

REDIRECT="$URL/oauth/instagram/callback"
printf "%s" "$REDIRECT" | pbcopy
open -a "Google Chrome" "$URL"

cat <<EOF

  ================================================================
   READY. Your redirect URL (already copied, just press Cmd+V):

     $REDIRECT

   (For TikTok use this one instead:  $URL/oauth/tiktok/callback )

   1. In Meta (Business login settings), paste it as the Redirect URL, Save.
   2. In the PeakCut tab that just opened: Settings > Connected apps >
      Instagram > paste app ID + app secret > Save > Connect.
   3. Log in as your Instagram account and press Allow.
  ================================================================

  When PeakCut shows Instagram "Connected", come back here and press Enter.
  (The tunnel closes and PeakCut starts normally again.)
EOF
while true; do
  if [ -z "$WARNED" ] && ! kill -0 $TUNNEL 2>/dev/null; then
    WARNED=1
    echo "\n  !! The tunnel stopped by itself. Close this window and double-click the helper again."
    echo "     (last lines of tunnel.log:)"; tail -5 "$LOG"
  fi
  read -t 10 && break
done
cleanup; TUNNEL=""; SERVER=""
trap - EXIT INT TERM HUP
echo "\n  Tunnel closed. Starting PeakCut normally at http://127.0.0.1:8765 ...\n"
exec .venv/bin/python -m studio.server
