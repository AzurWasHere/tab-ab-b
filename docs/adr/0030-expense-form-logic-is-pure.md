# 0030. Expense-form logic lives in pure `src/expense-form.ts`

Status: accepted

## Context

Issue #3, slice 6 (expenses). The expense form needs a consistent pattern for later forms to follow.

## Decision

Form state is typed text. `readForm` turns it into `ExpenseFields`. Validation is `checkExpense` from the action layer; the form adds no duplicate rules apart from the blank-description check.

## Consequences

Form logic is testable without rendering, and rules live once. Reason for rejecting alternatives not recorded.
