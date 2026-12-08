# 0026. UI changes that show a refusal and announce success use useChange()

Status: accepted

## Context

Issue #3, slice 5 (people and categories). ADR 0018 routes UI changes through `useAct()`. Name edits also need to show a refusal and announce success.

## Decision

UI changes that show a refusal and announce success use `useChange()` from `src/act.ts`. It builds on `useAct()` (ADR 0018): it returns the `Refusal` or `undefined`, ignores `save-failed` (shown by `act`), and announces the done message.

## Consequences

Screens do not call `useAct()` and `useAnnounce()` by hand for this. Reason for rejecting alternatives not recorded.
