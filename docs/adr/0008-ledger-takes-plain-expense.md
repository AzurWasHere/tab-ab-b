# 0008. Ledger functions take plain Expense and compute home amounts each time

Status: accepted

## Context

Issue #3, slice 2 (ledger engine). Balances need home-currency amounts.

## Decision

Ledger functions take the plain `Expense` shape from `src/domain/ledger.ts` and work out home-currency amounts each time through `expenseInHome`.

## Consequences

Rejected: storing converted amounts (reason not recorded).
