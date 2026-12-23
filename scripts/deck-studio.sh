#!/usr/bin/env bash
# Start an isolated local rehearsal. Prefer an existing Game Brain checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
revision=09d414a7c04267cc4fce539ffcfa78053801fd70
if [[ -z "${GAMEBRAIN_ROOT:-}" ]]; then
  if [[ -f ../gamebrain/playtest/graphogram.html ]]; then
    export GAMEBRAIN_ROOT="$PWD/../gamebrain"
  else
    export GAMEBRAIN_ROOT="$PWD/vendor/gamebrain"
    if [[ ! -e $GAMEBRAIN_ROOT ]]; then
      mkdir -p vendor
      tmp=$(mktemp -d vendor/gamebrain.XXXXXX)
      trap 'rm -rf -- "$tmp"' EXIT
      git -C "$tmp" init -q
      git -C "$tmp" fetch --quiet --depth 1 https://github.com/kggalvin/gamebrain.git "$revision"
      git -C "$tmp" checkout -q --detach "$revision"
      mv -T "$tmp" "$GAMEBRAIN_ROOT"
      trap - EXIT
    fi
  fi
fi
if [[ ! -f "$GAMEBRAIN_ROOT/playtest/graphogram.html" ]]; then
  echo 'Set GAMEBRAIN_ROOT to a Game Brain checkout.' >&2
  exit 1
fi
scripts/deck-sfu.sh start
export DECK_PORT="${DECK_PORT:-4319}"
exec node --env-file="$HOME/.local/state/game-deck/sfu.env" apps/game-deck/server.mjs
