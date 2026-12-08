# 0012. Saved lists are sorted by id; ids come from idMaker

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Lists in saved data must have a stable order that matches creation order.

## Decision

Every list in saved data is kept sorted by id. New ids come from `idMaker` in `src/state/model.ts`: a base-36 time, a counter and a random tail.

## Consequences

Rejected: UUIDs, which do not sort in creation order.
