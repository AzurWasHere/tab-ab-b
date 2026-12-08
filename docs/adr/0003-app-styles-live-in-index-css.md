# 0003. App styles live in `src/index.css`, no per-component CSS files

Status: accepted

## Context

Issue #1. `AGENTS.md` says to use the design tokens in `src/index.css` and extend variants rather than restyle locally. `src/App.css` was deleted. No existing token suited error text, and the accent purple is a poor error colour.

## Decision

All app styles go in `src/index.css`. Do not add CSS modules or per-component CSS files. Shared classes there: `.visually-hidden`, `.error`, `.notice`, `.empty`, `.card`, `.field`, `.row`, `.actions`, `.list`, `.item-row`, `.item-title`, `.amount`, `.check`. Button variants are `button.small` and `button.secondary`. Error text uses the `--error` token (`#b42318` light, `#f97066` dark, about 6.5:1 contrast on both backgrounds). Extend these classes and tokens before writing local styles.

## Consequences

One place to change look and feel. `index.css` grows. The unused starter token `--social-bg` was removed. Rejected: CSS modules and per-component files (reason: they restyle locally).
