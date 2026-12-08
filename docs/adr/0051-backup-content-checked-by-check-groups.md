# 0051. Backup content is checked by checkGroups

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). Imported backup content needs validating.

## Decision

Check backup content with exported `checkGroups` in `src/state/actions.ts`, the same rules as every change. A failure is a `ContentRefusal` (`group` index, `list`, `at`) extending the ADR 0010 refusal shape.

## Consequences

One rule set for live and imported data. Rejected: a separate validator in the backup module.
