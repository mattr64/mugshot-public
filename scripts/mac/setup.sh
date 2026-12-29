#!/bin/bash
# MUGSHOT · one-time setup for an Apple Silicon Mac.
# Installs Homebrew (if needed), Node.js, Ollama and Google Chrome,
# downloads the local vision model and installs MUGSHOT itself.
#   ./scripts/mac/setup.sh                       (default model)
#   MUGSHOT_MODEL=qwen3-vl:4b-instruct ./scripts/mac/setup.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
MODEL="${MUGSHOT_MODEL:-qwen3-vl:8b-instruct}"

step() { printf "\n\033[1;33m▶ %s\033[0m\n" "$*"; }
ok()   { printf "  \033[1;32m✓\033[0m %s\n" "$*"; }
fail() { printf "\n\033[1;31m✕ %s\033[0m\n" "$*"; exit 1; }
ollama_up() { curl -fs http://localhost:11434/api/version >/dev/null 2>&1; }

[ "$(uname -s)" = Darwin ] || fail "This script is for macOS. On Bazzite use scripts/bazzite/setup.sh"
[ "$(uname -m)" = arm64 ] || echo "  Note: this isn't an Apple Silicon Mac — the local AI will be slow."

step "Homebrew"
for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$("$b" shellenv)"; done
if ! command -v brew >/dev/null; then
  echo "  Installing Homebrew — it will ask for your Mac password."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  eval "$(/opt/homebrew/bin/brew shellenv)"
  grep -q 'brew shellenv' ~/.zprofile 2>/dev/null || echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
fi
ok "$(brew --version | head -1)"

step "Node.js"
if command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then
  ok "Node $(node -v) already installed"
else
  brew install node
  ok "Node $(node -v)"
fi

step "Ollama — runs the AI model on this Mac"
if ! command -v ollama >/dev/null && [ ! -d /Applications/Ollama.app ]; then
  brew install ollama
fi
if ! ollama_up; then
  if [ -d /Applications/Ollama.app ]; then open -a Ollama; else brew services start ollama; fi
  for _ in $(seq 1 30); do ollama_up && break; sleep 1; done
fi
ollama_up || fail "Ollama didn't start. Try: brew services restart ollama"
ok "Ollama is running (it starts automatically at login)"

step "Vision model: $MODEL (one-time download, a few GB)"
ollama pull "$MODEL"
ok "$MODEL ready"

step "Google Chrome — used for full-screen kiosk mode"
if [ -d "/Applications/Google Chrome.app" ]; then ok "already installed"; else brew install --cask google-chrome && ok "installed"; fi

step "MUGSHOT"
npm install --no-fund --no-audit
ok "installed"

printf "\n\033[1;32mAll set.\033[0m\n"
echo "  Start the kiosk now:         ./scripts/mac/start-kiosk.sh"
echo "  Start it at every login:     ./scripts/mac/autostart.sh install"
echo "  Control room:                http://localhost:8080/admin   (PIN 1234 — change it)"
