# ADR-001: Custom authoritative runtime over Colyseus

Status: Accepted
Date: 2026-12-20

## Context
We need an authoritative runtime that validates actions, serializes them, maintains ordered
revisions, deduplicates per actor, and produces snapshots/restores. Colyseus is a candidate
(see docs/research/opensource-candidates.md).

## Decision
Custom minimal runtime (`packages/game-runtime`) implementing the frozen `GameRuntime<S>`
interface from contracts.

## Alternatives
- Colyseus: mature, but brings its own protocol, room model and dependency surface. Its
  wire protocol would conflict with the frozen `play.session` envelope and its room lifecycle
  does not model prepare/commit/abort game switching or `mediaRoomId` persistence.
- boardgame.io: turn-based only; poor fit for realtime movement games.

## Consequences
- We own correctness of serialization, dedupe, revision fencing; covered by unit tests
  (duplicate exactly-once, stale revision, forged actor, cross-session rejection).
- Migration to Colyseus later would be a contract change requiring a new ADR.