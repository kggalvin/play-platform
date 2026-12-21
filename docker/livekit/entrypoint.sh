#!/bin/sh
# Export LIVEKIT_KEYS from the environment and exec livekit with the config.
# Keeps API credentials out of the image and the repo.
set -eu
: "${LIVEKIT_API_KEY:?LIVEKIT_API_KEY must be set}"
: "${LIVEKIT_API_SECRET:?LIVEKIT_API_SECRET must be set}"
export LIVEKIT_KEYS="${LIVEKIT_API_KEY}: ${LIVEKIT_API_SECRET}"
# The upstream image ships the binary at /livekit-server (not on PATH).
exec /livekit-server --config /etc/livekit/livekit.yaml "$@"