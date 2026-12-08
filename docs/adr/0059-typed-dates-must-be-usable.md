# 0059. Typed and imported dates must pass isUsableDate

Status: accepted

## Context

Issue #3, review fixes. Dates enter from typing, import and storage.

## Decision

Dates the user types or imports must pass `isUsableDate` (years 1900–2100); saved data is read with `isValidDate` only.

## Consequences

Typos like year 0202 are refused; old saved data still loads. Reason for rejecting alternatives not recorded.
