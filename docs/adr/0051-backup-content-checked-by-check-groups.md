# 0051. Backup content is checked by checkGroups

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). Imported backup content needs validating.

## Decision

Check backup content with exported `checkGroups` in `src/state/actions.ts`, the same rules as every change. A failure is a `ContentRefusal` (`group` index, `list`, `at`) extending the ADR 0010 refusal shape.

## Consequences

One rule set for live and imported data. Rejected: a separate validator in the backup module.

## Amendment: checkGroups rebuilds groups

Issue #3 review. `checkGroups` returns groups rebuilt from checked values only, never the input objects. An action stores nothing straight from a file.
