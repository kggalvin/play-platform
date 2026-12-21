# ADR-002: TURN topology

Status: Accepted
Date: 2026-12-20

## Decision
Ship a local coturn (`docker/turn/turnserver.conf`, compose service `turn`) alongside
LiveKit. The session service mints scoped LiveKit tokens; ICE servers (STUN + TURN with
static-auth credentials from env) are delivered to clients in `session.joined`. LiveKit's
own TURN can replace coturn later if SFU-relay coupling is desired; the client ICE config
shape does not change.

## Consequences
- No secrets in browser bundles: TURN credentials are per-session ephemeral (time-limited
  HMAC username/password minted by the session service from `TURN_STATIC_AUTH_SECRET`).
- Forced-relay behavior is verifiable by setting `iceTransportPolicy: 'relay'` in tests
  (QA-001 / INFRA-002 acceptance).