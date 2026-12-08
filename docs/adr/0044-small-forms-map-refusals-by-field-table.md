# 0044. Small forms map action refusals to a field through a `FIELD` table

Status: accepted

## Context

Issue #3, slice 9 (payments). The payment form is small; the full `errorKey` scheme (ADR 0031) is more than it needs.

## Decision

A small form maps an action refusal to a field with `FIELD: Partial<Record<ActionError, key>>` (`src/Payments.tsx`). A refusal not in the table shows as a focusable form-level alert (ADR 0032). The form does not copy action-layer rules such as `same-person`; it shows the action's refusal.

## Consequences

Light and short. Copying the rule into the form was rejected; reason beyond avoiding a second copy not recorded.
