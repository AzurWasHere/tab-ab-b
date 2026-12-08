# 0022. Theme tokens use light-dark() with color-scheme and data-theme

Status: accepted

## Context

Issue #3, slice 4 (app shell and groups). The app supports light, dark and device themes.

## Decision

Each colour token in `src/index.css` is `light-dark(light, dark)`. `color-scheme` on `<html>` picks the side: the device preference by default, or the remembered choice in `data-theme`.

## Consequences

Dark values are written once. Rejected: duplicating dark values in a media query and again in a `[data-theme]` block.
