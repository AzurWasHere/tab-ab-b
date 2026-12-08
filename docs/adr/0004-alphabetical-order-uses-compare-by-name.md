# 0004. Alphabetical order uses compareByName

Status: accepted

## Context

Issue #3, slice 1 (money engine). The penny rule and the UI must order people identically.

## Decision

Sort people alphabetically only with `compareByName` in `src/domain/shares.ts`: a fixed `'en'` collator that ignores capitals, with ties broken by id. Do not use `localeCompare` or other ad hoc sorts.

## Consequences

Order is the same on every machine and locale. Non-English names sort by English rules.
