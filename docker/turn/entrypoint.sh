#!/bin/sh
# Inject the static auth secret from the environment into the config, then
# exec coturn. Keeps secrets out of the image and the repo.
set -eu
: "${TURN_STATIC_AUTH_SECRET:?TURN_STATIC_AUTH_SECRET must be set}"
sed "s/__TURN_STATIC_AUTH_SECRET__/${TURN_STATIC_AUTH_SECRET}/" \
  /etc/coturn/turnserver.conf.tpl > /tmp/turnserver.conf
# The image ships the binary as turnserver (not coturn). This build binds
# loopback-only unless told which address to listen on, so pass
# --listening-ip=0.0.0.0 (compose publishes the port to the host).
# "$@" carries flag-style options (e.g. --log-file=stdout) from CMD.
exec turnserver -c /tmp/turnserver.conf --listening-ip=0.0.0.0 "$@"