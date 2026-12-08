# 0001. Validation returns `Result<T>`, never throws

Status: accepted

## Context

Issue #1. The UI must show plain-words validation messages. `parseTabData` must never throw.

## Decision

Every validation rule returns `Result<T>` from `src/tab/model.ts`: `{ ok: true; value } | { ok: false; error }`. The one exception is `validateExpense`, which returns `{ ok: false; errors }` with one message per field. Validation code must not throw to report invalid input.

## Consequences

The UI reads messages directly, with no try/catch. Rejected: throwing exceptions, because `parseTabData` must never throw.
