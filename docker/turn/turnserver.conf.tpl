# coturn template for Play Platform (ADR-002). The entrypoint substitutes
# __TURN_STATIC_AUTH_SECRET__ from the environment at container start, so no
# secret lives in the image or the repo.
listening-port=3478
fingerprint

realm=play.local
# Ephemeral users: username = expiry epoch, password = HMAC(secret, username).
# The session service mints these with TURN_STATIC_AUTH_SECRET; coturn
# validates with the same secret.
static-auth-secret=__TURN_STATIC_AUTH_SECRET__
no-cli
no-multicast-peers
min-port=49152
max-port=49999
verbose