# 0017. All UI text lives in src/i18n.ts

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). The UI needs English and Spanish text, and no i18n library is allowed.

## Decision

Every user-visible string is in the typed `en` and `es` objects in `src/i18n.ts`; `es` must match `Messages`, and the error map is `satisfies Record<ActionError,string>`, so a missing code fails the typecheck. No string literals for UI text in components.

## Consequences

A missing translation or error code fails `npm run typecheck`. Rejected: an i18n library (not allowed), per-component strings.
