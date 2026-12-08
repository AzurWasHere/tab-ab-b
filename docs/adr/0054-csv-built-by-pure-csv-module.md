# 0054. CSV files are built by a pure csv.ts

Status: accepted

## Context

Issue #3, slice 11 (backup, restore, CSV export). Expenses export to CSV for spreadsheets.

## Decision

Build CSV only in pure `src/csv.ts`: BOM, CRLF, RFC 4180 quoting, a `'` prefix on formula starts, `,` and `.` in English, `;` and `,` in Spanish, ISO dates.

## Consequences

Testable without the DOM; opens correctly in spreadsheets and resists formula injection. Reason for rejecting alternatives not recorded.
