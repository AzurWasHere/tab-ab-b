# 0009. checkRemovePerson returns counts, an exception to ADR 0001

Status: accepted

## Context

Issue #3, slice 2 (ledger engine). ADR 0001 gives `Result` an optional `at` only. The UI needs expense and payment counts when a person cannot be removed.

## Decision

`checkRemovePerson` in `src/domain/ledger.ts` returns `{ok:true}` or `{ok:false,error,expenses,payments}` with counts, not `Result`. This is the only exception to ADR 0001; the error is still a kebab-case code and it never throws.

## Consequences

Rejected: hiding the counts in `at`. Other domain functions still return `Result`.
