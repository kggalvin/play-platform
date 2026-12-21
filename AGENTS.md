# Agent rules
- Read architecture and versioned contracts before edits.
- `sessionId` and `mediaRoomId` persist across game changes; `gameInstanceId` changes.
- Game actions are server validated. Humans and agents use the same authorized path.
- P2P is demo-only in v0.1, not authoritative for durable outcomes.
- No cross-owner changes without architect review; document ADR for contract changes.
- Never put secrets in browser bundles; use short-lived scoped tokens.
- Complete a task only with code, passing tests, reproducible commands and evidence.
- Escalate missing contracts rather than inventing conflicting APIs.
