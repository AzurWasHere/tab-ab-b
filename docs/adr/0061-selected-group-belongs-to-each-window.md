# 0061. The selected group belongs to each window

Status: accepted

## Context

Issue #3, review fixes. Several windows can share saved data.

## Decision

The selected group belongs to each window: `receive` keeps this window's group unless it was deleted, and the last choice is still saved for the next load.

## Consequences

Windows do not switch each other's group. Reason for rejecting alternatives not recorded.
