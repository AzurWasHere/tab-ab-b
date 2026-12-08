# 0025. Adding or renaming by name uses NameForm

Status: accepted

## Context

Issue #3, slice 5 (people and categories). People and categories both add and rename by name; `GroupSettings` already has a similar form.

## Decision

Adding or renaming by name uses `NameForm` (`src/components/NameForm.tsx`). Its `onSubmit` returns the `Refusal` to show, or `undefined` when done. A rename that leaves the name unchanged is a no-op.

## Consequences

One form for every name edit. Rejected: copying the `GroupSettings` form pattern into each section (reason not recorded beyond duplication).
