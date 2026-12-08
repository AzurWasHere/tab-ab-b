# 0014. Repeat copies are derived data rebuilt by regenerate

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Repeating expenses must stay correct when undo, redo and the passing day interleave.

## Decision

A repeat copy has the fixed id `<series>:<date>` and is rebuilt by the idempotent `regenerate` in `src/state/actions.ts`. A series lists `skipped` dates that are never re-created (deleted or edited-alone copies).

## Consequences

Rejected: a "generated up to" date per series, which breaks when undo and the day change interleave.

## Amendment: "this and later" and copies edited alone

Issue #3 review. A copy edited alone is a plain expense that keeps the id `<series>:<date>`. The new series made by "this and later" has a new id, so before this amendment it re-created those dates.

- **Edit "this and later"**: the new series starts with `skipped` set to the old series' skipped dates from the edited copy's date on, plus the dates (from the id) of its copies edited alone from that date on. Copies edited alone keep their own edits and are not duplicated. Copies deleted alone do not come back. See `carriedSkips` in `src/state/actions.ts`.
- **Delete "this and later"**: also deletes the old series' copies edited alone from that date on, because the user asked to delete this one and all later ones. `endSeries(..., detached = true)` does this. Copies edited alone before that date stay.
