# 0002. Typed numbers are parsed to scaled integers

Status: accepted

## Context

Issue #3, slice 1 (money engine). Money maths must be exact. Reason for rejecting floats not recorded beyond that.

## Decision

Typed numbers parse to scaled integers: cents for money, rate in millionths, percent in hundredths, parts as whole numbers. Products that can exceed safe integer range use BigInt. See `parseNumber` in `src/domain/money.ts` and `src/domain/shares.ts`.

## Consequences

Results are exact and need an explicit penny rule. Rejected: floats and decimal strings.
