# 0010. State changes only through dispatch(Action); refusals may carry counts

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). The UI needs one entry point for every change, and a refusal shape for it.

## Decision

All state changes go through `dispatch(Action)` in `src/state`. A refusal is `{ok:false, error, at?, counts?}` (ADR 0001 shape, `at` per ADR 0007). `counts` is set only by `remove-person`, a further exception to ADR 0001 beside ADR 0009.

## Consequences

No code writes saved data directly. Other actions never return `counts`.
