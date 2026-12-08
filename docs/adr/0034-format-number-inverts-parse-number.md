# 0034. `formatNumber` shows saved numbers as editable text

Status: accepted

## Context

Issue #3, slice 6 (expenses). The expense form needs a consistent pattern for later forms to follow.

## Decision

`formatNumber` in `src/domain/money.ts` is the inverse of `parseNumber`. Use it whenever a saved number is shown back as editable text.

## Consequences

Edit then save round-trips without change. Reason for rejecting alternatives not recorded.
