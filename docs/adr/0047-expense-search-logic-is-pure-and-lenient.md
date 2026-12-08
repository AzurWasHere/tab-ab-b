# 0047. Search, filter and summary logic is pure and skips refused expenses

Status: accepted

## Context

Issue #3, slice 10 (search, filters, summary). `groupBalances` fails when the ledger refuses an expense; the same behaviour in totals would blank them for one bad expense.

## Decision

Search, filter and summary logic lives in the pure `src/expense-search.ts` (`matchesFilters`, `listTotal`, `byCategory`, `byMonth`). Its totals skip and count expenses the ledger refuses instead of failing, unlike `groupBalances`.

## Consequences

One bad expense does not blank the totals. Rejected: showing the Balances-style error instead (reason: it blanks everything).
