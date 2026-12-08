# 0055. Downloads go through download()

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). Backup and CSV both save a file from the browser.

## Decision

Save files only through `download()` in `src/Backup.tsx`: Blob plus temporary anchor, URL revoked on a later tick.

## Consequences

One place for the revoke timing. Reason for rejecting alternatives not recorded.
