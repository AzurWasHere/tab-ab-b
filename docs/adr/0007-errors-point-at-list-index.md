# 0007. Errors about a person or expense point at it by list index

Status: accepted

## Context

Issue #3, slice 2 (ledger engine). The UI must find the person or expense an error is about.

## Decision

Such errors set the `Result` field `at` (ADR 0001) to an index into the list the caller passed in (members or expenses).

## Consequences

Rejected: putting the `Person` object in the error.
