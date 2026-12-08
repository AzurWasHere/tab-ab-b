# 0042. Flow-specific form options are switched on by props

Status: accepted

## Context

Issue #3, slice 8 (repeating expenses). Repeat fields apply only in some expense flows.

## Decision

Options that apply only in some flows are enabled by props (`repeatChoices`, `initialRepeat`). Without them the fields are hidden and `readForm` returns no repeat.

## Consequences

One form serves every flow and flows that do not repeat are unchanged. Reason for rejecting alternatives not recorded.
