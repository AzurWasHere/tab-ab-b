# 0056. Import announcement reads the newest history entry

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). An imported group may be renamed, for example to Name (2).

## Decision

After an import, announce with `describe(t, history[0])`, so the text names the group as finally called.

## Consequences

The message matches the stored name. Reason for rejecting alternatives not recorded.
