# 0027. Row buttons use aria-describedby; row refusals use row-error

Status: accepted

## Context

Issue #3, slice 5 (people and categories). Row buttons ("Rename", "Remove") repeat per row and need an accessible link to the row.

## Decision

Row buttons use `aria-describedby` pointing at the row's name, not hidden text inside the button, so each button's name stays a single translated word. A refused row action shows as `.field-error.row-error` with `role="alert"` under the row's buttons.

## Consequences

Button names translate cleanly. Reason for rejecting alternatives beyond hidden text not recorded.
