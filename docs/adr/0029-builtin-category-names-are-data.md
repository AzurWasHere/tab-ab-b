# 0029. Built-in category names are data in BUILTIN_CATEGORY_NAMES

Status: accepted

## Context

Issue #3, slice 5 (people and categories). Name uniqueness must hold across every language of a built-in category (ADR 0006).

## Decision

Built-in category names in every language are kept as data in `BUILTIN_CATEGORY_NAMES` in `src/state/actions.ts`. `src/i18n.test.ts` checks it against `t.categories`.

## Consequences

Adding a language or renaming a built-in without updating the data fails the test. Reason for rejecting alternatives not recorded.
