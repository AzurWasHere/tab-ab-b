# 0021. Group sections are entries in SECTIONS

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). The group view shows several sections.

## Decision

Each group section is an entry in `SECTIONS` in `src/GroupView.tsx`; add a section by adding an entry.

## Consequences

Adding a section is one entry. Rejected for now: a tab widget.
