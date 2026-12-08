# 0013. Undo and redo save per-entity before/after changes, not snapshots

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Saved data lives in `localStorage`, which has a quota.

## Decision

The undo/redo history stores per-entity `before` and `after` changes (`src/state/changes.ts`), never whole-data snapshots.

## Consequences

History stays small enough for the quota. Rejected: snapshots, for the quota.
