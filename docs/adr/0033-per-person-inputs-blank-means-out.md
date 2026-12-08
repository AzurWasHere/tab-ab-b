# 0033. Per-person inputs: blank means not in it, labelled by name in a fieldset

Status: accepted

## Context

Issue #3, slice 6 (expenses). The expense form needs a consistent pattern for later forms to follow.

## Decision

In per-person inputs a blank value means the person is not in it. Each input is labelled with the person's name, inside a `fieldset` whose `legend` says what the value is.

## Consequences

Accessible names stay short and unique per person. Reason for rejecting alternatives not recorded.
