# 0023. Delete confirmations use Dialog with the safe button first

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). Deleting is destructive, and the opener may be deleted, losing focus.

## Decision

Delete confirmations use `Dialog` (`src/components/Dialog.tsx`) with the safe (cancel) button first. Pass `fallbackFocus` for when the opener is deleted.

## Consequences

Keyboard focus is never lost after a delete. Reason for rejecting alternatives not recorded.
