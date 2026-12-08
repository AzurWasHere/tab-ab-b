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
- Domain functions return `Result<T, E>` with kebab-case error codes and never throw for user input (`docs/adr/0001-domain-functions-return-result.md`).
- Typed numbers parse to scaled integers (cents, millionths, hundredths, whole parts); large products use BigInt (`docs/adr/0002-typed-numbers-are-scaled-integers.md`).
- Shares are `Share[]` of `{person:{id,name}, amount}` in input order, not maps by id (`docs/adr/0003-shares-are-ordered-arrays.md`).
- Alphabetical order everywhere uses `compareByName` (`docs/adr/0004-alphabetical-order-uses-compare-by-name.md`).
- Dates are `IsoDate` strings, compared as text and changed only through `src/domain/dates.ts` (`docs/adr/0005-dates-are-iso-strings.md`).
- Name uniqueness uses only `sameName` and `normalizeName` (`docs/adr/0006-name-uniqueness-uses-same-name.md`).
- Errors about a person or expense set `at` to an index into the list passed in (`docs/adr/0007-errors-point-at-list-index.md`).
- Ledger functions take plain `Expense` and compute home amounts via `expenseInHome`, never stored (`docs/adr/0008-ledger-takes-plain-expense.md`).
- `checkRemovePerson` returns its own shape with counts, the one exception to ADR 0001 (`docs/adr/0009-check-remove-person-returns-counts.md`).
- State changes only through `dispatch(Action)`; a refusal is `{ok:false, error, at?, counts?}`, `counts` only from `remove-person` (`docs/adr/0010-state-changes-only-through-dispatch.md`).
- Saved data references people and categories by id; engines get `Expense` via `toLedgerExpense`/`ledgerExpenses` (`docs/adr/0011-saved-data-references-by-id.md`).
- Saved lists are sorted by id; ids come from `idMaker`, not UUIDs (`docs/adr/0012-saved-lists-sorted-by-id.md`).
- Undo/redo saves per-entity `before`/`after` changes, not snapshots (`docs/adr/0013-undo-saves-entity-changes.md`).
- Repeat copies are derived: id `<series>:<date>`, rebuilt by idempotent `regenerate`, with `skipped` dates (`docs/adr/0014-repeat-copies-are-derived.md`).
- Payer errors from the action layer start with `payers-` (`docs/adr/0015-payer-errors-prefixed.md`).
- `save-failed` keeps the change in memory (`docs/adr/0016-save-failed-keeps-change.md`).
- All UI text lives in typed `en`/`es` in `src/i18n.ts`; the error map is `satisfies Record<ActionError,string>` (`docs/adr/0017-all-ui-text-in-i18n.md`).
- UI changes use `useAct()`, not `dispatch`, so `save-failed` is always shown (`docs/adr/0018-ui-changes-use-act.md`).
- Form fields use `Field` with a render prop; refusals are stored as codes and translated at render (`docs/adr/0019-form-fields-use-field.md`).
- Number and date inputs are controlled text plus a parse result `onChange(text, parsed)` (`docs/adr/0020-number-date-inputs-text-plus-parse.md`).
- Group sections are entries in `SECTIONS` in `src/GroupView.tsx` (`docs/adr/0021-group-sections-in-sections.md`).
- Theme tokens are `light-dark()` with `color-scheme` and `data-theme` on `<html>` (`docs/adr/0022-theme-uses-light-dark.md`).
- Delete confirmations use `Dialog` with the safe button first and `fallbackFocus` (`docs/adr/0023-delete-confirm-uses-dialog.md`).
- Editing one list item (rename, leave date, remove/delete confirmation) uses one `Dialog` per section driven by `{id, mode}`, with `fallbackFocus` on the add input (`docs/adr/0024-list-item-edits-use-one-dialog.md`).
- Adding or renaming by name uses `NameForm`; `onSubmit` returns the `Refusal` or `undefined`; an unchanged rename is a no-op (`docs/adr/0025-add-rename-uses-name-form.md`).
- UI changes that show a refusal and announce success use `useChange()` from `act.ts` (`docs/adr/0026-refusal-and-announce-use-use-change.md`).
- Row buttons use `aria-describedby` to the row's name; refused row actions show as `.field-error.row-error` with `role="alert"` (`docs/adr/0027-row-buttons-describe-by-name.md`).
- The UI shows a category name only through `categoryName(t, category)` (`docs/adr/0028-category-name-uses-category-name.md`).
- Built-in category names in every language are data in `BUILTIN_CATEGORY_NAMES`, checked by `i18n.test.ts` (`docs/adr/0029-builtin-category-names-are-data.md`).
- Expense-form logic is the pure `src/expense-form.ts`: typed-text state, `readForm`, validation via `checkExpense` (`docs/adr/0030-expense-form-logic-is-pure.md`).
- Form errors are keyed by location via `errorKey` and recomputed live after the first save attempt (`docs/adr/0031-form-errors-keyed-by-location.md`).
- Group-level errors are `.field-error` with `role="alert"`, `tabIndex=-1`, `data-error`; a failed save focuses the first `[aria-invalid=true], [data-error]`; it is linked to its controls through `linked`/`invalidBy` in `src/ExpenseForm.tsx`, and `NumberInput.describedBy` joins a field to it (`docs/adr/0032-group-errors-are-focusable-alerts.md`).
- Per-person inputs: blank means not in it; labelled by name in a `fieldset` with a `legend` (`docs/adr/0033-per-person-inputs-blank-means-out.md`).
- Show saved numbers as editable text with `formatNumber`, the inverse of `parseNumber` (`docs/adr/0034-format-number-inverts-parse-number.md`).
- Checkboxes and radios use the `.check` label class (`docs/adr/0035-checks-and-radios-use-check-class.md`).
- A receipt is a form mode (`receipt` + `withReceipt`), not a fifth `SplitKind` (`docs/adr/0036-receipt-is-a-form-mode.md`).
- Receipt line errors are keyed `line-<index>-name|price|sharers`, plus `lines`, `tax`, `tip` (`docs/adr/0037-receipt-line-errors-keyed-by-line.md`).
- Dynamic list rows have a stable `key` and `data-line` on the first input; focus moves there via a `{ key }` state and an effect (`docs/adr/0038-dynamic-list-rows-focus-by-key.md`).
- `NumberInput` takes `allowZero` where zero is valid (tax, tip); callers do not override error text (`docs/adr/0039-number-input-allow-zero.md`).
- Extra row detail on demand uses native `<details>`/`<summary>` (`.receipt-details`) (`docs/adr/0040-row-detail-uses-native-details.md`).
- A choice needed before a dialog's form is shown in the same `Dialog`, then replaced by the form, whose first field has `autoFocus`; never re-key the `Dialog` (`docs/adr/0041-dialog-pre-form-choice-replaced-by-form.md`).
- Flow-specific form options (`repeatChoices`, `initialRepeat`) are switched on by props; without them the fields are hidden and `readForm` returns no repeat (`docs/adr/0042-flow-specific-form-options-by-props.md`).
- The form uses the exported `checkRepeat` from the action layer for live checks, not its own copy of the rule (`docs/adr/0043-check-repeat-exported-for-live-form-check.md`).
- Small forms map action refusals to a field with a `FIELD` table; unmapped ones show as a focusable form-level alert; the form does not copy action rules (`docs/adr/0044-small-forms-map-refusals-by-field-table.md`).
- After an action removes a row without a stable key, focus goes to the button now at that index (or the last), else a `tabIndex=-1` empty-state paragraph, via `{ index }` state and an effect (`docs/adr/0045-removed-row-focus-by-index.md`).
- A row with no unique name has its buttons `aria-describedby` the whole row text, a departure from 0027 (`docs/adr/0046-row-buttons-describe-whole-row-when-unnamed.md`).
- Search, filter and summary logic is the pure `src/expense-search.ts`; its totals skip and count refused expenses instead of failing (`docs/adr/0047-expense-search-logic-is-pure-and-lenient.md`).
- A live result that changes while typing is announced via `useAnnounce` after an 800 ms pause (`ANNOUNCE_DELAY`), not `role=status` (`docs/adr/0048-live-results-announced-after-pause.md`).
- Summaries are `<table class="summary">` with caption, `th scope=row`, `tfoot` total and an `aria-hidden` `.bar` (`docs/adr/0049-summaries-are-tables-with-bars.md`).
- Months show only through `formatMonth(YYYY-MM, lang)`, Intl in UTC (`docs/adr/0050-months-shown-with-format-month.md`).
- Backup content is validated only by `checkGroups`; `checkGroups` returns groups rebuilt from checked values only, never the input objects; failure is a `ContentRefusal` extending the ADR 0010 shape (`docs/adr/0051-backup-content-checked-by-check-groups.md`).
- An imported group always gets fresh `idMaker` ids in the old ids' sorted order; repeat copies follow their series (`docs/adr/0052-imported-groups-get-fresh-ids.md`).
- Backups are `{app, version, exported, kind, data:{groups}}` read by `readBackup`; newer version is `newer-version`; `kind` tells all from group (`docs/adr/0053-backup-file-format.md`).
- CSV is built only by pure `src/csv.ts` (BOM, CRLF, RFC 4180, `'` prefix on formula starts, per-language separators, ISO dates) (`docs/adr/0054-csv-built-by-pure-csv-module.md`).
- File downloads go only through `download()` in `src/Backup.tsx` (Blob, temporary anchor, URL revoked on a later tick) (`docs/adr/0055-downloads-go-through-download.md`).
- After an import, announce `describe(t, history[0])`, not the file's group name (`docs/adr/0056-import-announcement-reads-newest-history.md`).
- Unreadable saved data is kept under `tab:data:backup:<ms>`, never overwritten, and reported through `AppState.recovered` until `dismiss-recovered` (`docs/adr/0057-unreadable-saved-data-is-backed-up.md`).
- When storage is full, saving drops the oldest redo, then undo steps, then halves history, so the current data is always saved first (`docs/adr/0058-full-storage-drops-history-first.md`).
- Dates the user types or imports must pass `isUsableDate` (years 1900–2100); saved data is read with `isValidDate` only (`docs/adr/0059-typed-dates-must-be-usable.md`).
- When the button that had focus disappears (dismissing a notice), focus moves to `#groups-title`, as ADR 0023 does for delete (`docs/adr/0060-focus-falls-back-to-groups-title.md`).
- The selected group belongs to each window: `receive` keeps this window's group unless it was deleted; the last choice is still saved (`docs/adr/0061-selected-group-belongs-to-each-window.md`).
- Text uses the shown language (`ShownLanguage` / `useT()`), not `settings.language`; a language change from another window waits until no dialog is open (`docs/adr/0062-text-uses-shown-language.md`).

## Review checklist

### Client bundle

- Secrets or private environment values reaching the bundle.

### Accessibility

- Semantic HTML; keyboard access; focus behaviour; accessible names and form labels; dialogs, popovers and menus; responsive layout.
