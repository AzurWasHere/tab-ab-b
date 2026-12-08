# Tab

A single-page web app built with Vite, React and TypeScript, tested with Vitest. It has no backend: everything runs in the browser.

## Project

| Key         | Value                                                                                                                                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base`      | `origin/main`                                                                                                                                                                                                                      |
| `adr`       | `docs/adr`                                                                                                                                                                                                                         |
| `interface` | Single-page React app. Entry `src/main.tsx`, root component `src/App.tsx`. There is no router, so screens are components under `src/`. Shared components go in `src/components/`. Design tokens are the CSS variables in `src/index.css`. |

## Gates

| Gate           | Command                                                 | Notes                                    |
| -------------- | ------------------------------------------------------- | ---------------------------------------- |
| `setup`        | `npm ci`                                                |                                          |
| `copy`         | `none`                                                  | The repo needs no untracked files.       |
| `lint`         | `npm run lint`                                          | ESLint.                                  |
| `format`       | `none`                                                  | No formatter is configured.              |
| `typecheck`    | `npm run typecheck`                                     | `tsc -b`.                                |
| `test`         | `npm test`                                              | Vitest; passes when there are no tests.  |
| `test-related` | `npx vitest related --run --passWithNoTests <files>`    |                                          |
| `test-shared`  | `none`                                                  | No test uses a shared resource.          |
| `build`        | `npm run build`                                         |                                          |
| `dev`          | `npm run dev -- --port <port>`                          | `http://localhost:<port>`                |

## Visual verification

Unattended: yes

1. Load the `agent-browser` skill, then run `agent-browser skills get core` for usage; if the command is missing, use `npx agent-browser`.
2. Start `dev` inside the worktree on a free port other than 5173, which the user may be using.
3. Exercise the changed UI: navigate, interact, check the console for errors, and confirm each acceptance criterion visually. Check a narrow viewport (about 390px).
4. Save screenshots of the changed states to the screenshot folder the delegation names, never inside the worktree, and list their paths.
5. Stop the dev server.

If the change cannot be seen working, say so; never imply verification that did not happen.

## Conventions

- Reuse the repo's components and the design tokens in `src/index.css` before writing new markup; extend variants rather than restyle locally.
- Semantic HTML before ARIA; keyboard access and visible focus are required; handle loading, empty and error states.
- Validate every input at the boundary where it enters the app.
- Validation rules return `Result<T>` from `src/tab/model.ts` and never throw (`validateExpense` returns `errors`, one per field). See `docs/adr/0001-result-type-for-validation.md`.
- Tab rules live in `src/tab/`; UI imports from `src/tab/index.ts` and does not re-implement them. See `docs/adr/0002-tab-rules-live-in-src-tab.md`.
- App styles live in `src/index.css`; no per-component CSS files; errors use the `--error` token. See `docs/adr/0003-app-styles-live-in-index-css.md`.
- Browser storage IO lives only in `src/storage.ts`; state changes go through `App.update`, which saves; no save in a `useEffect`. See `docs/adr/0004-browser-storage-in-src-storage-ts.md`.
- Backup file IO lives only in `src/backup.ts` (not `src/tab/` or components); functions return `Result`/strings and never throw. See `docs/adr/0005-backup-file-io-in-src-backup-ts.md`.
- When the whole state is replaced, `App` bumps `generation` in the `key` of stateful screens (`People`, `Expenses`) so they remount. See `docs/adr/0006-remount-stateful-screens-on-full-replace.md`.

## Review checklist

### Client bundle

- Secrets or private environment values reaching the bundle.

### Accessibility

- Semantic HTML; keyboard access; focus behaviour; accessible names and form labels; dialogs, popovers and menus; responsive layout.
