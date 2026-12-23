#!/usr/bin/env bash
# Disposable, single-machine LiveKit for Game Deck. No changes to the system deployment.
set -euo pipefail
umask 077
state="$HOME/.local/state/game-deck"
unit=game-deck-sfu.service
version=1.14.1

healthy() {
  systemctl --user is-active --quiet "$unit" &&
    [[ "$(curl -fsS --noproxy '*' --max-time 2 http://127.0.0.1:17980/)" == OK ]]
}

status() {
  if healthy; then
    echo 'LiveKit ready on 127.0.0.1 (TCP 17980, UDP 17982).'
  else
    echo 'Local Game Deck LiveKit is unavailable.' >&2
    return 1
  fi
}

case "${1:-status}" in
  status) status; exit ;;
  stop) systemctl --user stop "$unit"; exit ;;
  start) ;;
  *) echo 'Usage: scripts/deck-sfu.sh start|status|stop' >&2; exit 2 ;;
esac

if [[ $EUID == 0 || $(uname -s) != Linux ]]; then
  echo 'Run as a regular Linux user with a systemd user session.' >&2
  exit 1
fi
mkdir -p "$state"
cd "$state"
chmod 700 .
exec 9>launcher.lock
flock 9
if systemctl --user is-active --quiet "$unit"; then status; exit; fi

# Official GitHub release asset digests. Verify the cache every time before extracting.
case "$(uname -m)" in
  aarch64|arm64) arch=arm64; digest=b1c0e69aee187f43b31bf819abd269458a1d592cea10a6b2e7b839739740d21b ;;
  x86_64|amd64) arch=amd64; digest=29343c0fec9fd0ef87e68fd339eb7aae4b8c9c22217db7b5695bb0290f91eb54 ;;
  *) echo 'Use a Linux arm64 or amd64 machine.' >&2; exit 1 ;;
esac
archive="livekit_${version}_linux_${arch}.tar.gz"
tmp="$(mktemp -d ./setup.XXXXXXXX)"
if [[ ! -f $archive ]]; then
  curl --proto '=https' --retry 2 --max-time 120 -fsSL \
    "https://github.com/livekit/livekit/releases/download/v$version/$archive" -o "$tmp/$archive"
  mv "$tmp/$archive" .
fi
if ! echo "$digest  $archive" | sha256sum --check --status; then
  echo "LiveKit verification failed. Inspect $state/$archive before retrying." >&2
  exit 1
fi
tar -xzf "$archive" -C "$tmp" livekit-server
chmod 700 "$tmp/livekit-server"
mv "$tmp/livekit-server" "livekit-server-$version"

if [[ ! -e sfu.env ]]; then
  key="deck$(openssl rand -hex 8)"
  secret="$(openssl rand -hex 32)"
  printf '%s\n' 'DECK_LIVEKIT_URL=ws://127.0.0.1:17980' \
    "DECK_LIVEKIT_KEY=$key" "DECK_LIVEKIT_SECRET=$secret" > "$tmp/sfu.env"
  mv "$tmp/sfu.env" .
fi
chmod 600 sfu.env
# Read generated values as data. Do not execute the environment file.
key=$(sed -n 's/^DECK_LIVEKIT_KEY=//p' sfu.env)
secret=$(sed -n 's/^DECK_LIVEKIT_SECRET=//p' sfu.env)
if [[ ! $key =~ ^deck[0-9a-f]{16}$ || ! $secret =~ ^[0-9a-f]{64}$ ]] ||
   ! grep -qxF 'DECK_LIVEKIT_URL=ws://127.0.0.1:17980' sfu.env; then
  echo "Invalid local settings in $state/sfu.env" >&2
  exit 1
fi

# The WebRTC TCP listener binds all interfaces, so use the loopback UDP mux only.
cat > "$tmp/sfu.yaml" <<EOF
port: 17980
bind_addresses: ["127.0.0.1"]
rtc:
  node_ip: 127.0.0.1
  use_external_ip: false
  enable_loopback_candidate: true
  interfaces:
    includes: ["lo"]
  ips:
    includes: ["127.0.0.1/32"]
  tcp_port: 0
  udp_port: 17982
  stun_servers: ["127.0.0.1:17982"]
logging:
  level: warn
keys:
  "$key": "$secret"
EOF
mv "$tmp/sfu.yaml" .
rmdir "$tmp"
systemd-run --user --collect --unit="$unit" --working-directory="$state" \
  "$state/livekit-server-$version" --config "$state/sfu.yaml"
for attempt in {1..50}; do
  if healthy 2>/dev/null; then break; fi
  sleep 0.1
done
status
