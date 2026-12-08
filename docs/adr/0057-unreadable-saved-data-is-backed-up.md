# 0057. Unreadable saved data is backed up, never overwritten

Status: accepted

## Context

Issue #3, review fixes. Saved data that cannot be read must not be lost to the next save.

## Decision

Unreadable saved data is kept under `tab:data:backup:<ms>`, never overwritten, and reported through `AppState.recovered` until `dismiss-recovered`.

## Consequences

The user can recover or export the old data. Reason for rejecting alternatives not recorded.
