# 0003. Shares are arrays of person and amount in input order

Status: accepted

## Context

Issue #3, slice 1 (money engine). The penny rule needs each person's name to order leftover cents.

## Decision

Shares are `Share[]`, each `{person:{id,name}, amount}`, in input order. Do not use maps keyed by id. See `src/domain/shares.ts`.

## Consequences

Names travel with amounts, so the penny rule needs no lookup. Finding a person by id is a scan. Rejected: maps by id (names would be lost).
