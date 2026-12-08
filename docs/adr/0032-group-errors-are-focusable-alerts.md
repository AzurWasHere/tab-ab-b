# 0032. Group-level errors are focusable `.field-error` alerts

Status: accepted

## Context

Issue #3, slice 6 (expenses). The expense form needs a consistent pattern for later forms to follow.

## Decision

An error about a whole group of inputs is a `.field-error` paragraph with `role="alert"`, `tabIndex={-1}` and `data-error`. A failed save focuses the first `[aria-invalid=true], [data-error]`.

## Consequences

Keyboard and screen-reader users land on the first problem. Reason for rejecting alternatives not recorded.

## Amendment: linking errors to controls

Issue #3 review. A group error is linked to its controls through `linked` / `invalidBy` in `src/ExpenseForm.tsx`. `NumberInput.describedBy` is how a field joins a group error.
