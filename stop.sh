#!/bin/sh
set -eu
DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PROJECT=play-platform
COMPOSE="$DIR/compose.yaml"
. "$DIR/../_lib.sh"
dc_down "$@"