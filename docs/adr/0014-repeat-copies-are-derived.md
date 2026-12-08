# 0014. Repeat copies are derived data rebuilt by regenerate

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Repeating expenses must stay correct when undo, redo and the passing day interleave.

## Decision

A repeat copy has the fixed id `<series>:<date>` and is rebuilt by the idempotent `regenerate` in `src/state/actions.ts`. A series lists `skipped` dates that are never re-created (deleted or edited-alone copies).

## Consequences

Rejected: a "generated up to" date per series, which breaks when undo and the day change interleave.
