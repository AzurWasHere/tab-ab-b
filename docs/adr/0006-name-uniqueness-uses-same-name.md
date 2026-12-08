# 0006. Name uniqueness uses sameName and normalizeName

Status: accepted

## Context

Issue #3, slice 2 (ledger engine). Names must be unique per person.

## Decision

Check name uniqueness only with `sameName` and `normalizeName` from `src/domain/names.ts`: accent-sensitive, case-insensitive collator, matching `compareByName` (ADR 0004).

## Consequences

Rejected: `toLowerCase` equality, which misses Unicode-equivalent forms.
