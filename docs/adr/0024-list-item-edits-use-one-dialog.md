# 0024. A list section edits one item through one Dialog

Status: accepted

## Context

Issue #3, slice 5 (people and categories). Rename, leave date, and remove or delete confirmation need a UI on each row.

## Decision

Editing one item in a list (rename, leave date, remove or delete confirmation) uses a single `Dialog` per section, driven by `{id, mode}` state, with `fallbackFocus` set to the section's add input.

## Consequences

Rows stay light. Rejected: an inline edit form in each row, too heavy at 390px.
