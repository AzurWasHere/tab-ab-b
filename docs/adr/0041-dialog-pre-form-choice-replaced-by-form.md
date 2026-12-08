# 0041. A choice before a dialog's form is shown in the same Dialog, then replaced by the form

Status: accepted

## Context

Issue #3, slice 8 (repeating expenses). Editing a repeat copy asks for the repeat scope before the form appears.

## Decision

Show the choice in the `Dialog`, then replace its content with the form in the same `Dialog`. The form's first field has `autoFocus` so focus moves into it.

## Consequences

Focus and the dialog stay stable. Rejected: re-keying the `Dialog`, because the native close event of the removed dialog closes the flow.
