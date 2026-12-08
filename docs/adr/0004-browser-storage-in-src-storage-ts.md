# 0004. Browser storage IO lives in `src/storage.ts`

Status: accepted

## Context

Issue #1. `src/tab/` must stay pure (ADR 0002). Saved data can be unreadable, and storage can be blocked or full.

## Decision

All browser storage IO lives in `src/storage.ts`, never in `src/tab/`. Its functions take an injectable `TabStorage` and return notices (plain-words strings) instead of throwing, in the spirit of ADR 0001. All state changes go through `App.update(next)`, which saves. Do not save from a `useEffect` on state.

## Consequences

Storage is testable with a fake. Unreadable data is copied aside, and not overwritten when the copy fails. Rejected: a `useEffect` on state, which would save on mount and could overwrite unreadable data when the copy failed.
