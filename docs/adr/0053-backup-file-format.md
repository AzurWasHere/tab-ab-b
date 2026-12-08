# 0053. Backup file format and readBackup

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). Backups need a stable, versioned file format.

## Decision

A backup is `{app:'tab', version, exported, kind:'all'|'group', data:{groups}}`, read by `readBackup` in `src/state/backup.ts`. A version above the current one is `newer-version`. A full or one-group backup is told apart by `kind`, not by counting groups.

## Consequences

Old apps refuse newer files cleanly. Reason for rejecting alternatives not recorded.
