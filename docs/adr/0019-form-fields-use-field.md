# 0019. Form fields use Field with a render prop

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). Form errors must be announced and must follow the language.

## Decision

Form controls are wrapped in `Field` (`src/components/Field.tsx`) with a render prop. The error is `role="alert"` and linked by `aria-describedby`. Refusals are stored as codes and translated at render.

## Consequences

Switching language re-translates shown errors. Rejected: storing message text.
