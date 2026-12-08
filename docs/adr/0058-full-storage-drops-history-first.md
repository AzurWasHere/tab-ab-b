# 0058. When storage is full, saving drops history before current data

Status: accepted

## Context

Issue #3, review fixes. Browser storage can be full.

## Decision

When storage is full, saving drops the oldest redo, then undo steps, then halves history, so the current data is always saved first.

## Consequences

Current data survives a full store; undo depth may shrink. Reason for rejecting alternatives not recorded.
