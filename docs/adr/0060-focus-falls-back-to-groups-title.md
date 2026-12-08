# 0060. Focus falls back to #groups-title when its button disappears

Status: accepted

## Context

Issue #3, review fixes. Dismissing a notice removes the button that had focus.

## Decision

When the button that had focus disappears (dismissing a notice), focus moves to `#groups-title`, the same fallback ADR 0023 uses for delete.

## Consequences

Keyboard focus is never lost. Reason for rejecting alternatives not recorded.
