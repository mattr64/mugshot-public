#!/bin/bash
# Double-click on a Mac: runs setup the first time, then starts the kiosk.
cd "$(dirname "$0")"
[ -d node_modules ] || ./scripts/mac/setup.sh || { read -r -p "Setup failed — press Enter to close"; exit 1; }
./scripts/mac/start-kiosk.sh
