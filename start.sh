#!/bin/sh
# Start the Play Platform stack (web, session-service, mcp-gateway, coturn)
# and wait for the session service health endpoint.
set -eu
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PROJECT=play-platform
COMPOSE="$DIR/compose.yaml"
export SESSION_PORT="${SESSION_PORT:-8940}"
export WEB_PORT="${WEB_PORT:-8941}"
export MCP_PORT="${MCP_PORT:-8942}"
HEALTH="http://127.0.0.1:${SESSION_PORT}/healthz"
. "$DIR/../_lib.sh"
dc_up "$@"