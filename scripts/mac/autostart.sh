#!/bin/bash
# Start MUGSHOT automatically when this Mac user logs in.
#   ./scripts/mac/autostart.sh install
#   ./scripts/mac/autostart.sh uninstall
# Tip: also turn on automatic login and turn off sleep in System Settings.
set -euo pipefail
cd "$(dirname "$0")/../.."
DIR="$(pwd)"
AGENTS="$HOME/Library/LaunchAgents"
NODE="$(command -v node || echo /opt/homebrew/bin/node)"
UID_NUM="$(id -u)"

server_plist() { cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.mugshot.server</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>server/index.js</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$DIR/logs/server.log</string>
  <key>StandardErrorPath</key><string>$DIR/logs/server.log</string>
</dict></plist>
PLIST
}

kiosk_plist() { cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.mugshot.kiosk</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DIR/scripts/mac/start-kiosk.sh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key><string>$DIR/logs/kiosk.log</string>
  <key>StandardErrorPath</key><string>$DIR/logs/kiosk.log</string>
</dict></plist>
PLIST
}

case "${1:-}" in
  install)
    mkdir -p "$AGENTS" logs
    server_plist > "$AGENTS/com.mugshot.server.plist"
    kiosk_plist > "$AGENTS/com.mugshot.kiosk.plist"
    for l in server kiosk; do
      launchctl bootout "gui/$UID_NUM/com.mugshot.$l" 2>/dev/null || true
      launchctl bootstrap "gui/$UID_NUM" "$AGENTS/com.mugshot.$l.plist"
    done
    echo "✓ MUGSHOT will start at login. Logs: $DIR/logs/"
    ;;
  uninstall)
    for l in kiosk server; do
      launchctl bootout "gui/$UID_NUM/com.mugshot.$l" 2>/dev/null || true
      rm -f "$AGENTS/com.mugshot.$l.plist"
    done
    echo "✓ Autostart removed."
    ;;
  *) echo "Usage: $0 install | uninstall"; exit 1 ;;
esac
