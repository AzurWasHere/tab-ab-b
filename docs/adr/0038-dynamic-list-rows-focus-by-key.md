# 0038. Dynamic list rows have a stable key and focus through data-line

Status: accepted

## Context

Issue #3, slice 7 (receipts). Adding or removing a row must move focus predictably.

## Decision

A dynamic list row has a stable `key` and a `data-line` attribute on its first input. After adding or removing a row, focus goes to that input through a `{ key }` state object and an effect.

## Consequences

Focus survives re-ordering and removal. Reason for rejecting alternatives not recorded.
