# 0049. Summaries are accessible tables with a decorative bar

Status: accepted

## Context

Issue #3, slice 10. Summaries by category and by month show a total per row and a visual share.

## Decision

A summary is a `<table class="summary">` with a caption, `th scope="row"` labels, a `tfoot` total, and an `aria-hidden` `.bar` whose width is a share of the largest row. The label column is `width:100%` so the bar scales across it.

## Consequences

The data is readable by assistive tech; the bar is decoration only. Reason for rejecting alternatives not recorded.
