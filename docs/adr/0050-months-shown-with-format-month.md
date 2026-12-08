# 0050. Months are shown through formatMonth

Status: accepted

## Context

Issue #3, slice 10. The by-month summary needs a readable month in each language.

## Decision

Show a `YYYY-MM` month only through `formatMonth(month, lang)` in `src/i18n.ts`, which uses Intl in UTC.

## Consequences

Month names follow the language and do not shift with the local time zone. Reason for rejecting alternatives not recorded.
