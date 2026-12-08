# 0001. Domain functions return Result and do not throw for user input

Status: accepted

## Context

Issue #3, slice 1 (money engine). Domain code handles typed user input, which is often invalid, and the UI must show a message for each failure.

## Decision

Domain functions return `Result<T, E>`: `{ok:true,value}` or `{ok:false,error,at?}`. `error` is a kebab-case string code that the UI translates; `at` is an optional position. They never throw for user input. See `src/domain/money.ts`.

## Consequences

Callers must handle failure, and the UI owns the wording. Rejected: throwing errors, and returning messages (reasons not recorded).

Exception: `checkRemovePerson` returns its own shape with counts (ADR 0009).
