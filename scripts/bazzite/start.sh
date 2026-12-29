#!/bin/bash
# Starts the Ollama container and the MUGSHOT server. Ctrl+C stops the server.
cd "$(dirname "$0")/../.."
podman container exists ollama 2>/dev/null && podman start ollama >/dev/null
echo "Kiosk: http://localhost:8080   Admin: http://localhost:8080/admin   Barista: http://localhost:8080/barista"
exec npm start
