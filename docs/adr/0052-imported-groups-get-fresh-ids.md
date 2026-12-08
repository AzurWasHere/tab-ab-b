# 0052. An imported group always gets fresh ids

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). Imported ids may collide with existing ones.

## Decision

An imported group always gets fresh `idMaker` ids, assigned in the old ids' sorted order. Repeat copy ids follow their series.

## Consequences

One path, no collision test. Rejected: remapping only colliding ids (more branches, same result).
