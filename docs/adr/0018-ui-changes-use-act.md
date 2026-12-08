# 0018. UI changes go through useAct(), not dispatch

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). ADR 0016: `save-failed` keeps the change, so the user must always be told.

## Decision

Components change state with `useAct()` (`src/act.ts`), never `dispatch` directly, so `save-failed` is always shown. Only a saved data change clears the warning, not a settings action.

## Consequences

No screen checks `save-failed` itself. Rejected: checking `save-failed` in each screen.
