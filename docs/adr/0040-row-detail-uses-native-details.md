# 0040. Extra row detail uses native details and summary

Status: accepted

## Context

Issue #3, slice 7 (receipts). A list row needs extra detail on demand.

## Decision

A list row shows extra detail on demand with a native `<details>`/`<summary>` (`.receipt-details`). The nested `li` resets the `.rows li` styling.

## Consequences

No script, keyboard access built in. Reason for rejecting alternatives not recorded.
