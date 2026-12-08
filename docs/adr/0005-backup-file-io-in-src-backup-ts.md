# 0005. Backup file IO lives in `src/backup.ts`

Status: accepted

## Context

Issue #1. Backup download and file reading touch browser APIs (`Blob`, object URLs, `File`). `src/tab/` must stay pure (ADR 0002). Same shape of problem as ADR 0004 for storage.

## Decision

All backup file IO lives in `src/backup.ts`, never in `src/tab/` or the components. Its functions return a `Result` (ADR 0001) or a string and never throw.

## Consequences

Backup IO is testable without rendering `Backup.tsx`. Rejected: `src/storage.ts` (that file is about localStorage) and inline in `Backup.tsx` (not testable).
