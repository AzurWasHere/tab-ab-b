# 0037. Receipt line errors are keyed by line index

Status: accepted

## Context

Issue #3, slice 7 (receipts). Receipt lines need per-field errors (extends ADR 0031).

## Decision

Line errors use `line-<index>-name`, `line-<index>-price` and `line-<index>-sharers`. Receipt-wide errors use `lines`, `tax` and `tip`.

## Consequences

Each error maps to one field. Rejected: dropping them into `form`.
