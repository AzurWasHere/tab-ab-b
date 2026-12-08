# 0062. Text uses the shown language, not settings.language

Status: accepted

## Context

Issue #3, review fixes. A language change from another window must not change text under an open dialog.

## Decision

Text uses the shown language (`ShownLanguage` / `useT()`), not `settings.language` read directly: a language change from another window waits until no dialog is open in this one.

## Consequences

Open dialogs do not change language mid-use. Reason for rejecting alternatives not recorded.
