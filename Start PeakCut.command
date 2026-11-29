#!/bin/zsh
# Double-click to start PeakCut and open it in Chrome. Close this window (or press Ctrl+C) to stop it.
eval "$(/opt/homebrew/bin/brew shellenv)"
cd "$(dirname "$0")"

if lsof -tiTCP:8765 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "\n  PeakCut is already running. Opening it in Chrome...\n"
  open -a "Google Chrome" "http://127.0.0.1:8765"
  exit 0
fi

(sleep 4; open -a "Google Chrome" "http://127.0.0.1:8765") &
exec .venv/bin/python -W ignore::DeprecationWarning -m studio.server
