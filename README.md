# Tab: arm B of a groundwork A/B test

This app was built by `/groundwork:one-shot`, the one-request-to-one-pull-request skill in groundwork 5.7.0, from the prompt below, with nobody answering questions. It is one half of an A/B test of [groundwork](https://github.com/AzurWasHere/groundwork). The other half, built from the same prompt by one plain Claude Code session with no plugin, is [tab-ab-a](https://github.com/AzurWasHere/tab-ab-a).

![The app this run built, holding one group, three people and three expenses](docs/screenshot.jpg)

|                       | Arm A: plain Claude Code | Arm B: `/groundwork:one-shot` |
| --------------------- | ------------------------ | ----------------------------- |
| Model                 | Claude Opus 5.5, high effort | Claude Opus 5.5, high effort |
| Judge's checks passed | 53 of 53                 | 52 of 53                      |
| Time                  | 24 minutes               | 164 minutes                   |
| Estimated API cost    | $5.82                    | $60.83                        |

The judge was a separate Claude session that used each app in a browser without knowing which arm built it. It checked behaviour only, not how the app looks. Each arm ran once.

The run wrote its own plan as [issue #3](https://github.com/AzurWasHere/tab-ab-b/issues/3), built it in 11 slices with 24 subagents, and opened [pull request #4](https://github.com/AzurWasHere/tab-ab-b/pull/4). The decisions it made are listed in that issue and that pull request. The conventions it recorded are in [`docs/adr`](docs/adr). The one check it failed: it left no start instructions or list of decisions in the repository itself. Its steps for trying the app were only in its closing chat message.

To run it: `npm ci`, then `npm run dev`.

The `main` branch holds the starting point both arms were given. This branch, `big-test`, holds the result.

<details>
<summary>The prompt, word for word</summary>

````text
/groundwork:one-shot I want an app called Tab for keeping track of shared money in groups, like trips with friends or a shared house. Everything stays in my browser: no accounts, no server, nothing to pay.

Groups
- I can have several groups. Each has a name, a home currency (like USD or EUR), and its own people and expenses. Two groups can't have the same name, ignoring capitals and extra spaces. Deleting a group asks me first.

People
- I add people to a group by name. No duplicates (ignoring capitals and extra spaces) and no blank names.
- I can rename a person, and the new name shows everywhere.
- I can mark that a person left the group on a date. They can't be put in expenses dated after that, but their old expenses and balance stay.
- I can remove a person only if they are in no expense or payment. Otherwise tell me why not.

Expenses
- Each expense has a description, a date, a category, an amount, a currency, who paid, and who shares it.
- Categories: start me with Food, Travel, Housing, Fun and Other. I can add, rename and delete categories. Deleting one moves its expenses to Other.
- More than one person can pay for the same expense. What they paid must add up to the amount exactly.
- There are four ways to share an expense:
  - Evenly.
  - Exact amounts I type for each person. They must add up to the amount.
  - Percentages for each person, up to two decimals. They must add up to 100.
  - Parts, like 2 parts for Ann and 1 part for Bob. Whole numbers only.
- The penny rule, for every way of sharing: work out each person's exact share, drop any fraction of a cent, then hand the leftover cents out one each in alphabetical order of the people sharing. Totals must never be off by a penny.
- Refuse amounts that make no sense: zero, negative, letters, fractions of a cent.

Receipts
- Instead of one amount, I can enter a receipt: several lines, each with a name, a price and who shares that line (evenly, with the penny rule), plus tax and a tip for the whole receipt.
- Tax and tip are each shared in proportion to what each person's lines came to, using the penny rule.
- The expense amount is the lines plus tax plus tip.

Other currencies
- An expense can be in a different currency from the group's. I type the exchange rate for that expense, up to six decimals (for example 1 EUR = 1.085 USD).
- Work out everyone's share in the expense's own currency first. Then convert: the total is converted and rounded to the nearest cent (half a cent rounds up). Each share is converted and any fraction of a cent dropped, then leftover cents go one each in alphabetical order so the shares add up to the converted total. What the payers paid is converted the same way.
- Balances are always in the group's home currency.

Repeating expenses
- An expense can repeat every week or every month, forever or until an end date.
- Every copy that is due up to today is in the list. If I set the first date in the past, the copies between then and today appear straight away. When I open the app on a later day, the newly due ones are added.
- Monthly on the 29th, 30th or 31st uses the last day of shorter months.
- When I change or delete a repeating expense, ask me: just this one, or this one and all later ones.

Payments and settling up
- I can record a payment: who paid whom, how much, and when. Payments count in the balances.
- Balances: how much each person owes or is owed overall.
- Settle up: who should pay whom. Whoever owes the most pays whoever is owed the most, and keep going until everyone is even. Ties go alphabetically.
- Each suggested payment has a button to mark it as paid, which records it as a payment.

Finding things
- I can search expenses by text and filter by person, category and date range, all at once. Show the total of what is listed.
- A summary shows spending per category and per month.

Mistakes and history
- Undo and redo for everything I do, at least 20 steps back, and it still works after I reload the page.
- A history list shows every change with its time, newest first.

Saving and moving data
- Everything is still there when I close the page and come back.
- If I have Tab open in two windows, a change in one shows up in the other without reloading.
- I can save a backup of everything, or of one group, and load it back. Loading one group when a group with that name exists asks me: replace it, keep both (the new one gets a number after its name), or cancel.
- I can export a group's expenses as a spreadsheet file that opens in Excel.
- Loading a damaged or wrong file changes nothing and tells me what is wrong.

Using it
- English and Spanish, with a switch that is remembered. In Spanish, amounts are shown and typed like 1.234,56 and dates are day/month/year.
- Light and dark looks: follow my device, with a switch that is remembered.
- It works on a phone, and with the keyboard alone. Error messages are read out by a screen reader.

When you are done, tell me how to open it, and write down every decision you made for me.

Do not ask me anything. If something is unclear, decide yourself and tell me what you decided.
````

</details>

Everything below this line is the README as the run left it: the starting template, unchanged.

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
