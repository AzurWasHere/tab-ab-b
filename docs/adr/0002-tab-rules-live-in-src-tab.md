# 0002. All Tab rules live in `src/tab/`

Status: accepted

## Context

Issue #1. Reason for the choice: keep the rules pure and testable in one place.

## Decision

Money, ledger, data and validation rules live in `src/tab/`. UI code imports them from `src/tab/index.ts` and does not re-implement them.

## Consequences

Rules are tested without the UI. Rejected: spreading rules across components.
