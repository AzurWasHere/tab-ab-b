# 0016. save-failed keeps the change in memory

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Saving to `localStorage` can fail.

## Decision

When saving fails, `dispatch` returns the refusal `save-failed` but the change stays applied in memory (`src/state/store.ts`). It is the only refusal after which the change is applied.

## Consequences

The user keeps their work. Rejected: refusing the change.
