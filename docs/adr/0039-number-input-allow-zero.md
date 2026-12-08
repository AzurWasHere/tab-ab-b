# 0039. NumberInput has an allowZero variant

Status: accepted

## Context

Issue #3, slice 7 (receipts). Tax and tip may be zero, but NumberInput rejects zero.

## Decision

`NumberInput` takes an optional `allowZero` for amounts where zero is valid (tax, tip). Callers do not override the error text.

## Consequences

Zero handling stays inside the component. Rejected: the caller overriding the error text.
