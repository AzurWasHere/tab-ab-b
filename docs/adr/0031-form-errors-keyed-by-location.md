# 0031. Form errors are keyed by location and recomputed live

Status: accepted

## Context

Issue #3, slice 6 (expenses). The expense form needs a consistent pattern for later forms to follow.

## Decision

Form errors are keyed by location (`share-<id>`, `paid-<id>`, `payer`, `payers`, `sharers`, `form`...) through `errorKey`. After the first save attempt they are recomputed live from the form, not kept as stale refusals.

## Consequences

Errors clear as soon as the input is fixed. Reason for rejecting alternatives not recorded.
