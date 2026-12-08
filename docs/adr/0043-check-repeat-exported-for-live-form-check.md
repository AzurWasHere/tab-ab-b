# 0043. `checkRepeat` is exported from the action layer for the form

Status: accepted

## Context

Issue #3, slice 8 (repeating expenses). The form shows the end-date check live. Follows ADR 0030.

## Decision

`checkRepeat` (`src/state/actions.ts`) is exported and the form calls it. The form must not restate the repeat rule.

## Consequences

The rule lives once, in the action layer. Reason for rejecting alternatives not recorded.
