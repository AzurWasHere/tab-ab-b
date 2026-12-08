# 0020. Number and date inputs are controlled text plus a parse result

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). Typed numbers and dates are formatted per language, and must not be rewritten while typing.

## Decision

`NumberInput` and `DateInput` hold controlled text and call `onChange(text, parsed)` with the parse result. The group view remounts on language change.

## Consequences

Typed text is never rewritten. Rejected: re-formatting typed text on a language switch.
