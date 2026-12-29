#!/bin/bash
# Starts Ollama + the MUGSHOT server, keeps the Mac awake, and opens Chrome
# full-screen on the kiosk. Quit the kiosk with Cmd+Q.
set -uo pipefail
cd "$(dirname "$0")/../.."
PORT="${PORT:-8080}"
URL="http://localhost:$PORT"
for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done

# 1. Ollama (local AI)
if ! curl -fs http://localhost:11434/api/version >/dev/null 2>&1; then
  if [ -d /Applications/Ollama.app ]; then open -a Ollama; else brew services start ollama >/dev/null; fi
fi

# 2. MUGSHOT server — skipped if it's already running (e.g. via autostart)
mkdir -p logs
if ! curl -fs "$URL/api/ping" >/dev/null 2>&1; then
  PORT="$PORT" nohup node server/index.js >> logs/server.log 2>&1 &
fi
for _ in $(seq 1 30); do curl -fs "$URL/api/ping" >/dev/null 2>&1 && break; sleep 1; done

# 3. Keep the screen and Mac awake while this script runs
caffeinate -dimsu -w $$ &

# 4. Chrome in kiosk mode, with its own profile so the kiosk flags always apply.
#    The first time, allow camera access (macOS and Chrome will both ask).
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --kiosk --app="$URL" \
  --user-data-dir="$HOME/.mugshot-chrome" \
  --autoplay-policy=no-user-gesture-required \
  --no-first-run --noerrdialogs --disable-infobars \
  --disable-session-crashed-bubble --overscroll-history-navigation=0 \
  >/dev/null 2>&1
