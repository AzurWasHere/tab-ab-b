# 0046. Row buttons describe the whole row when a row has no unique name

Status: accepted

## Context

Issue #3, slice 9 (payments). ADR 0027 points row buttons at the row's name. A payment has no unique name.

## Decision

Where a row has no unique name, its buttons use `aria-describedby` pointing at the whole row text (for example "Ana paid Bob $10.00 date"). This is a small departure from ADR 0027, which still applies to named rows.

## Consequences

Each button is still told apart by its description. Reason for rejecting alternatives not recorded.
