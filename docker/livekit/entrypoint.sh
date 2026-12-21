#!/bin/sh
# Export LIVEKIT_KEYS from the environment and exec livekit with the config.
# Keeps API credentials out of the image and the repo.
set -eu
: "${LIVEKIT_API_KEY:?LIVEKIT_API_KEY must be set}"
: "${LIVEKIT_API_SECRET:?LIVEKIT_API_SECRET must be set}"
export LIVEKIT_KEYS="${LIVEKIT_API_KEY}: ${LIVEKIT_API_SECRET}"

# Advertised ICE address.
#
# LiveKit's default is to discover this by STUNning the internet
# (`use_external_ip`). That is wrong on any host whose default route leaves
# through a VPN or a second uplink: the STUN reply reports the tunnel exit,
# LiveKit cannot validate it, advertises it anyway, and every client sends
# connectivity checks to an address with no return path.
#
# DNS already states where this deployment is reachable, so use it. Set
# LIVEKIT_ADVERTISE_HOST to a name (resolved here) or LIVEKIT_NODE_IP to an
# address. Resolution failure is fatal rather than silently falling back to
# STUN, because a wrong candidate fails later and much less clearly.
if [ -z "${LIVEKIT_NODE_IP:-}" ] && [ -n "${LIVEKIT_ADVERTISE_HOST:-}" ]; then
  LIVEKIT_NODE_IP=$(getent hosts "${LIVEKIT_ADVERTISE_HOST}" | awk '{print $1; exit}')
  if [ -z "${LIVEKIT_NODE_IP}" ]; then
    echo "entrypoint: cannot resolve LIVEKIT_ADVERTISE_HOST=${LIVEKIT_ADVERTISE_HOST}" >&2
    exit 1
  fi
  echo "entrypoint: advertising ${LIVEKIT_NODE_IP} (resolved from ${LIVEKIT_ADVERTISE_HOST})"
fi

set -- --config /etc/livekit/livekit.yaml "$@"
if [ -n "${LIVEKIT_NODE_IP:-}" ]; then
  set -- "$@" --node-ip "${LIVEKIT_NODE_IP}"
fi

# The upstream image ships the binary at /livekit-server (not on PATH).
exec /livekit-server "$@"