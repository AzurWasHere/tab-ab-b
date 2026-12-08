# 0011. Saved data references people and categories by id

Status: accepted

## Context

Issue #3, slice 3 (saved state, undo, sync). Saved data must survive renames.

## Decision

Saved data refers to people and categories by id, not by name or embedded copy. Domain engines receive the ledger `Expense` (ADR 0008) only through `toLedgerExpense` / `ledgerExpenses` in `src/state/model.ts`.

## Consequences

One place resolves ids to the plain shapes the engines take. Reason for id-over-name not recorded beyond this.
