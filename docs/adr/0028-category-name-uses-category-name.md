# 0028. The UI shows category names only through categoryName()

Status: accepted

## Context

Issue #3, slice 5 (people and categories). Built-in categories store one name but display in the current language.

## Decision

The UI never shows a category's stored name directly; it always uses `categoryName(t, category)`.

## Consequences

Built-in categories follow the language. Reason for rejecting alternatives not recorded.
