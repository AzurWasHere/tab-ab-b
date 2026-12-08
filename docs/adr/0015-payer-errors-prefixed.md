# 0015. Payer errors from the action layer start with payers-

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Payer and split validation reuse the same share errors.

## Decision

Errors from validating payers in the action layer are the split error code prefixed `payers-` (type `payers-${SplitError}`).

## Consequences

Callers can tell payer errors from split errors. Reason beyond this not recorded.
