#!/bin/bash
# MUGSHOT · test setup for Bazzite / Fedora Atomic with an AMD GPU (e.g. 7900 XTX).
# Runs Ollama in a Podman container with ROCm, so nothing is layered onto the OS.
set -euo pipefail
cd "$(dirname "$0")/../.."
MODEL="${MUGSHOT_MODEL:-qwen3-vl:8b-instruct}"

step() { printf "\n\033[1;33m▶ %s\033[0m\n" "$*"; }
ok()   { printf "  \033[1;32m✓\033[0m %s\n" "$*"; }
fail() { printf "\n\033[1;31m✕ %s\033[0m\n" "$*"; exit 1; }
ollama_up() { curl -fs http://localhost:11434/api/version >/dev/null 2>&1; }

step "Ollama (ROCm) in Podman"
if ollama_up && ! podman container exists ollama 2>/dev/null; then
  ok "An Ollama is already running on port 11434 — using it"
else
  if ! podman container exists ollama 2>/dev/null; then
    podman run -d --name ollama \
      --device /dev/kfd --device /dev/dri \
      --group-add keep-groups --security-opt label=disable \
      -p 127.0.0.1:11434:11434 \
      -v ollama:/root/.ollama \
      docker.io/ollama/ollama:rocm
  fi
  podman start ollama >/dev/null
  for _ in $(seq 1 60); do ollama_up && break; sleep 1; done
  ollama_up || fail "Ollama didn't start. Check: podman logs ollama"
  ok "Ollama running"
  if podman logs ollama 2>&1 | grep -qiE 'gfx1100|amdgpu|rocm.*(found|compatible)'; then ok "GPU detected"; else
    echo "  Couldn't confirm the GPU from the logs. Check with: podman logs ollama | grep -i -E 'gpu|rocm|gfx'"; fi
fi
OLLAMA="ollama"; podman container exists ollama 2>/dev/null && OLLAMA="podman exec ollama ollama"

step "Vision model: $MODEL"
$OLLAMA pull "$MODEL"
ok "$MODEL ready"

step "Node.js"
if command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then
  ok "Node $(node -v)"
elif command -v brew >/dev/null; then
  brew install node && ok "Node $(node -v)"
else
  fail "Node.js 20+ is needed. Bazzite ships Homebrew: run 'brew install node', then re-run this script."
fi

step "MUGSHOT"
npm install --no-fund --no-audit
ok "installed"

printf "\n\033[1;32mAll set.\033[0m Run ./scripts/bazzite/start.sh, then open http://localhost:8080 in Chrome or Firefox.\n"
