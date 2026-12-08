# 0005. Dates are IsoDate strings changed only through dates.ts

Status: accepted

## Context

Issue #3, slice 2 (ledger engine). Ledger code orders and shifts dates. Reason for the choice not recorded.

## Decision

Dates are `IsoDate` `YYYY-MM-DD` strings, compared as text and changed only through `src/domain/dates.ts`.

## Consequences

Rejected: `Date` objects and parsing with `new Date(string)` (reason not recorded).
