# 0036. A receipt is a form mode, not a fifth SplitKind

Status: accepted

## Context

Issue #3, slice 7 (receipts). Receipts needed a place in the expense form.

## Decision

A receipt is `receipt: boolean` on the form, set through `withReceipt`, like `several`. It is not a fifth `SplitKind`. The amount choice sits above the currency. The split fields it replaces are kept so switching back restores them.

## Consequences

Amount field stays visible. Rejected: a fifth how-to-share radio, because it hides the Amount field from far down the form.
