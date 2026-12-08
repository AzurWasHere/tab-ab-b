# 0048. A live result that changes while typing is announced after a pause

Status: accepted

## Context

Issue #3, slice 10. A result count changes as the user types in search or filters; screen reader users need to hear it without every keystroke being read.

## Decision

Announce a live result through `useAnnounce` after an 800 ms pause (`ANNOUNCE_DELAY`, in `src/Expenses.tsx`), with the text worked out when the change is made.

## Consequences

Users hear the final result, not each keystroke. Rejected: `role="status"` on the visible line, which would read every keystroke.
