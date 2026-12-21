# ADR-005: Host migration

Status: Deferred (out of scope for v0.1)
Date: 2026-12-20

## Decision
v0.1 has a single designated host per session (creator). If the host leaves, the session
continues; host-only powers (game switch approval, orchestrator proposals) are inert until
a new host is manually promoted by an operator via the database. No automatic migration.

## Rationale
Host migration requires consensus on liveness, authority transfer fencing, and media
room ownership semantics that the frozen contracts do not model. Adding it now would
violate the "escalate missing contracts rather than inventing conflicting APIs" rule.

## Migration path
Model `session.host.transferred` in contracts v0.2 with an epoch bump on host change, then
implement promotion policy (oldest remaining participant by join order is the natural
candidate).