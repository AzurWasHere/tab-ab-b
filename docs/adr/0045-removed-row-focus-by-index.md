# 0045. After an action removes a row, focus goes by index

Status: accepted

## Context

Issue #3, slice 9 (settle up). Marking a suggestion paid removes its row and would drop focus. Rows here have no stable key, so ADR 0038 does not fit.

## Decision

Keep a `{ index }` state (a new object each time) and an effect (`SettleUp` in `src/Balances.tsx`). Focus the button now at that index, or the last one. If none are left, focus the empty-state paragraph, which has `tabIndex={-1}`.

## Consequences

Keyboard focus is never lost. Use ADR 0038 instead where rows have a stable key. Reason for rejecting alternatives not recorded.
