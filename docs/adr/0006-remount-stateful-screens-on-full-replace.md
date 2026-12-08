# 0006. Remount stateful screens when the whole state is replaced

Status: accepted

## Context

Issue #1. Restoring a backup replaces the whole state. `People` and `Expenses` hold local drafts and edits that would otherwise keep stale values.

## Decision

When the whole state is replaced, `App` bumps a `generation` counter used in the `key` of each stateful screen (`People`, `Expenses`), so they remount and local state resets. A new stateful screen must take the same key.

## Consequences

One place resets all screens. Rejected: a reset prop or effect per screen (more code, easy to miss one) and relying on the `find()` fallback in `Expenses` (an edit of an expense whose id is also in the backup would keep stale values).
