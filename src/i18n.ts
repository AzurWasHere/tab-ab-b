import { createContext, useContext } from 'react'
import { CURRENCIES, formatAmount, type Currency, type NumberError, type NumberKind, type Result } from './domain/money'
import { isUsableDate, isValidDate, type IsoDate } from './domain/dates'
import type { ActionError, Counts, DataAction } from './state/actions'
import type { BackupError } from './state/backup'
import type { BuiltinCategory, Category, Language, ListKey, LogEntry, Theme } from './state/model'
import { useAppState } from './state/store'
import type { RepeatChoice, SplitKind } from './expense-form'

/** History parameters with amounts, dates, category keys, repeats and scopes already in words. */
type V = Record<string, string>
type DateError = 'empty' | 'invalid-date'

const DECIMALS: Record<NumberKind, number> = { amount: 2, rate: 6, percent: 2, parts: 0 }
const plural = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`

const en = {
  lang: 'en' as Language,
  appName: 'Tab',
  tagline: 'Shared money in groups, kept in this browser.',
  settings: 'Settings',
  language: 'Language',
  theme: 'Theme',
  themes: { system: 'Device', light: 'Light', dark: 'Dark' } satisfies Record<Theme, string>,
  undo: 'Undo',
  redo: 'Redo',
  undoWhat: (what: string) => `Undo: ${what}`,
  redoWhat: (what: string) => `Redo: ${what}`,
  undone: (what: string) => `Undid: ${what}`,
  redone: (what: string) => `Redid: ${what}`,
  groups: 'Groups',
  newGroup: 'New group',
  name: 'Name',
  homeCurrency: 'Home currency',
  createGroup: 'Create group',
  created: (name: string) => `Group “${name}” created.`,
  noGroups: 'No groups yet',
  noGroupsHint: 'Create a group for a trip, a shared house or anything you pay for together.',
  groupSettings: 'Group settings',
  groupName: 'Group name',
  rename: 'Rename',
  renamed: (name: string) => `Group renamed to “${name}”.`,
  changeCurrency: 'Change currency',
  currencyChanged: (currency: string) => `Home currency changed to ${currency}.`,
  deleteGroup: 'Delete group',
  deleteTitle: (name: string) => `Delete “${name}”?`,
  deleteBody: 'Its people, categories, expenses and payments are deleted too. You can undo this.',
  deleted: (name: string) => `Group “${name}” deleted.`,
  cancel: 'Cancel',
  delete: 'Delete',
  save: 'Save',
  add: 'Add',
  people: 'People',
  noPeople: 'No people yet. Add everyone who pays or shares.',
  personName: 'Person’s name',
  leftOn: (date: string) => `Left on ${date}`,
  markLeft: 'Mark as left',
  changeLeft: 'Change leave date',
  clearLeft: 'Clear leave date',
  leaveDate: 'Leave date',
  leaveTitle: (name: string) => `When did ${name} leave?`,
  leaveBody: 'They can still be in expenses up to that day, but not after it.',
  renamePerson: (name: string) => `Rename ${name}`,
  remove: 'Remove',
  removeTitle: (name: string) => `Remove ${name}?`,
  removeBody: 'They are taken out of the group. You can undo this.',
  personAdded: (name: string) => `${name} added.`,
  personRenamed: (name: string) => `Renamed to ${name}.`,
  personLeft: (name: string, date: string) => `${name} left on ${date}.`,
  leaveCleared: (name: string) => `Leave date of ${name} cleared.`,
  personRemoved: (name: string) => `${name} removed.`,
  categoryList: 'Categories',
  categoryName: 'Category name',
  renameCategory: (name: string) => `Rename category “${name}”`,
  deleteCategory: (name: string) => `Delete category “${name}”?`,
  deleteCategoryBody: (other: string) => `Its expenses move to ${other}. You can undo this.`,
  otherLocked: (other: string) => `${other} cannot be renamed or deleted: expenses from deleted categories move here.`,
  categoryAdded: (name: string) => `Category “${name}” added.`,
  categoryRenamed: (name: string) => `Category renamed to “${name}”.`,
  categoryDeleted: (name: string) => `Category “${name}” deleted.`,
  expenses: 'Expenses',
  addExpense: 'Add expense',
  editExpense: 'Edit expense',
  edit: 'Edit',
  noExpenses: 'No expenses yet.',
  needPeople: 'Add people first: every expense needs someone who paid and someone who shares it.',
  description: 'Description',
  date: 'Date',
  category: 'Category',
  amount: 'Amount',
  currency: 'Currency',
  rateLabel: (from: string, to: string) => `1 ${from} = ? ${to}`,
  inHome: (amount: string) => `In the home currency: ${amount}`,
  leftBefore: (names: string) => `Not listed, as they left before this date: ${names}.`,
  paidBy: 'Paid by',
  whoPaid: 'Who paid',
  severalPayers: 'Several people paid',
  howToShare: 'How to share',
  splits: { even: 'Evenly', exact: 'Exact amounts', percent: 'Percentages', parts: 'Parts' } satisfies Record<SplitKind, string>,
  sharesLegend: {
    even: 'Who shares',
    exact: 'Amount for each person',
    percent: 'Percentage for each person',
    parts: 'Parts for each person',
  } satisfies Record<SplitKind, string>,
  blankHint: 'Leave blank for anyone not in it.',
  leftToAssign: (x: string) => `Left to assign: ${x}`,
  overBy: (x: string) => `Too much by ${x}`,
  allAssigned: 'All assigned.',
  amountFrom: 'Enter the amount as',
  oneAmount: 'One amount',
  receipt: 'Receipt',
  receiptLines: 'Receipt lines',
  line: (n: number) => `Line ${n}`,
  item: 'Item',
  price: 'Price',
  sharedBy: 'Shared by',
  addLine: 'Add line',
  removeLine: (n: number) => `Remove line ${n}`,
  tax: 'Tax',
  tip: 'Tip',
  extrasHint: 'Leave blank for none. Each is shared in proportion to what each person’s lines cost.',
  receiptAmount: (x: string) => `Amount (lines + tax + tip): ${x}`,
  eachShare: 'Each person’s share',
  receiptSummary: (n: number) => `Receipt, ${plural(n, 'line', 'lines')}`,
  receiptLine: (name: string, price: string, people: string) => `${name}: ${price}, ${people}`,
  paidByList: (list: string) => `Paid by ${list}`,
  sharesList: (list: string) => `Shares: ${list}`,
  repeat: 'Repeat',
  repeatChoices: { never: 'Never', week: 'Every week', month: 'Every month' } satisfies Record<RepeatChoice, string>,
  endDate: 'End date (optional)',
  repeatHint:
    'The first copy is on the date above. Copies up to today appear now; later ones appear on their day. Monthly on the 29th–31st uses the last day of shorter months. Leave the end date blank to repeat forever.',
  repeats: (every: 'week' | 'month', until?: string) => `Repeats every ${every}${until ? ` until ${until}` : ''}`,
  changeWhich: 'This expense repeats. Change just this one, or this one and all later ones?',
  deleteWhich: 'This expense repeats. Delete just this one, or this one and all later ones? You can undo this.',
  justThisOne: 'Just this one',
  thisAndLater: 'This one and all later ones',
  deleteExpense: (d: string) => `Delete expense “${d}”?`,
  deleteExpenseBody: 'You can undo this.',
  expenseAdded: (d: string) => `Expense “${d}” added.`,
  expenseSaved: (d: string) => `Expense “${d}” saved.`,
  expenseDeleted: (d: string) => `Expense “${d}” deleted.`,
  searchFilters: 'Search and filters',
  search: 'Search',
  searchHint: 'Description or receipt line; capitals and accents do not count.',
  person: 'Person',
  everyone: 'Everyone',
  allCategories: 'All categories',
  from: 'From',
  to: 'To',
  clearFilters: 'Clear filters',
  listed: (n: number, total: string) => `${plural(n, 'expense', 'expenses')}, total ${total}`,
  noMatches: 'No expenses match these filters.',
  notCounted: (n: number) =>
    n === 1
      ? '1 expense is left out of the totals because it has a problem. Edit or delete it.'
      : `${n} expenses are left out of the totals because they have a problem. Edit or delete them.`,
  summary: 'Summary',
  byCategory: 'Spending by category',
  byMonth: 'Spending by month',
  month: 'Month',
  total: 'Total',
  balances: 'Balances',
  owes: (x: string) => `owes ${x}`,
  isOwed: (x: string) => `is owed ${x}`,
  isEven: 'is even',
  balancesError: (description: string, reason: string) =>
    `Balances cannot be worked out: the expense “${description}” has a problem. ${reason} Edit or delete that expense.`,
  settleUp: 'Settle up',
  settleHint: 'Mark as paid records the payment with today’s date. You can undo it.',
  allEven: 'Everyone is even.',
  pays: (from: string, to: string, x: string) => `${from} pays ${to} ${x}`,
  markPaid: 'Mark as paid',
  payments: 'Payments',
  noPayments: 'No payments yet.',
  needTwoPeople: 'Add at least two people to record a payment.',
  recordPayment: 'Record payment',
  editPayment: 'Edit payment',
  paidTo: 'Paid to',
  amountIn: (currency: string) => `Amount (${currency})`,
  paymentRow: (from: string, to: string) => `${from} paid ${to}`,
  deletePayment: (from: string, to: string) => `Delete the payment from ${from} to ${to}?`,
  deletePaymentBody: 'You can undo this.',
  paymentAdded: (from: string, to: string, x: string) => `Payment from ${from} to ${to}, ${x}, recorded.`,
  paymentSaved: (from: string, to: string, x: string) => `Payment from ${from} to ${to}, ${x}, saved.`,
  paymentDeleted: (from: string, to: string, x: string) => `Payment from ${from} to ${to}, ${x}, deleted.`,
  backup: 'Backup',
  backupHint: 'Everything is kept only in this browser. Save a backup file to keep it safe or to move it to another device.',
  saveBackup: 'Save a backup of everything',
  loadBackup: 'Load a backup',
  saveGroupBackup: 'Save a backup of this group',
  exportCsv: 'Export expenses as a spreadsheet (CSV)',
  fileSaved: (file: string) => `Saved as ${file}.`,
  replaceAllTitle: 'Replace all data?',
  replaceAllBody: (now: number, next: number) =>
    `You have ${plural(now, 'group', 'groups')} now; the backup has ${plural(next, 'group', 'groups')}. Everything is replaced by the backup. You can undo this.`,
  replaceAll: 'Replace all data',
  allReplaced: (n: number) => `All data replaced by the backup: ${plural(n, 'group', 'groups')}.`,
  clashTitle: (name: string) => `A group named “${name}” already exists`,
  clashBody: 'Replace it with the one in the backup, or keep both? If you keep both, the new one gets a number after its name. You can undo this.',
  replaceGroup: 'Replace it',
  keepBoth: 'Keep both',
  groupLoaded: (name: string) => `Group “${name}” loaded from the backup.`,
  backupErrors: {
    'too-large': 'This file is too large to be a Tab backup (over 5 MB). Nothing was changed.',
    unreadable: 'This file could not be read. Nothing was changed.',
    'not-json': 'This file is not a Tab backup: it is not JSON. Nothing was changed.',
    'not-backup': 'This file is not a Tab backup. Nothing was changed.',
    'newer-version': 'This backup was made by a newer version of Tab, so it cannot be loaded here. Nothing was changed.',
    'invalid-content': 'This backup is damaged. Nothing was changed.',
  } satisfies Record<BackupError, string>,
  inGroup: (name: string) => `group “${name}”`,
  backupItem: {
    people: (name: string) => `person “${name}”`,
    categories: (name: string) => `category “${name}”`,
    expenses: (name: string) => `expense “${name}”`,
    series: (name: string) => `repeating expense “${name}”`,
    payments: (n: string) => `payment ${n}`,
  } satisfies Record<ListKey, (name: string) => string>,
  backupProblem: (where: string, reason: string) => `This backup is damaged (${where}): ${reason} Nothing was changed.`,
  csv: {
    date: 'Date',
    description: 'Description',
    category: 'Category',
    amount: 'Amount',
    currency: 'Currency',
    rate: 'Rate',
    home: (currency: string) => `Amount in ${currency}`,
    paidBy: 'Paid by',
    share: (name: string, currency: string) => `Share of ${name} (${currency})`,
  },
  history: 'History',
  noHistory: 'No changes yet.',
  saveFailed:
    'Your last change was not saved: this browser’s storage is full or blocked. It is still on screen, but it will be lost when you reload or close the page.',
  dismiss: 'Dismiss',
  recovered:
    'Your saved data could not be read, so Tab started empty. The old data was kept in this browser: download it to keep a copy.',
  downloadRecovered: 'Download the old data',
  dateHint: 'mm/dd/yyyy',
  categories: { food: 'Food', travel: 'Travel', housing: 'Housing', fun: 'Fun', other: 'Other' } satisfies Record<
    BuiltinCategory,
    string
  >,
  every: { week: 'weekly', month: 'monthly' } as Record<string, string>,
  scope: { this: 'just this one', 'this-and-later': 'this one and later ones' } as Record<string, string>,
  usedIn: (c: Counts) =>
    'It appears in: ' +
    [
      c.expenses && plural(c.expenses, 'expense', 'expenses'),
      c.payments && plural(c.payments, 'payment', 'payments'),
      c.series && plural(c.series, 'repeating expense', 'repeating expenses'),
    ]
      .filter(Boolean)
      .join(', ') +
    '.',
  dateError: { empty: 'Enter a date.', 'invalid-date': 'Enter a real date as mm/dd/yyyy.' } satisfies Record<DateError, string>,
  numberError: (code: NumberError, kind: NumberKind): string => {
    switch (code) {
      case 'empty':
        return 'Enter a number.'
      case 'invalid':
        return 'Enter a number like 1,234.56.'
      case 'zero':
        return 'Enter a number above zero.'
      case 'negative':
        return 'Negative numbers are not allowed.'
      case 'too-many-decimals':
        return DECIMALS[kind] === 0 ? 'Enter a whole number.' : `Use at most ${DECIMALS[kind]} decimals.`
      case 'too-large':
        return kind === 'percent' ? 'Enter at most 100.' : 'That number is too large.'
    }
  },
  errors: {
    'unknown-group': 'That group no longer exists.',
    'unknown-person': 'That person is no longer in the group.',
    'unknown-category': 'That category no longer exists.',
    'unknown-expense': 'That expense no longer exists.',
    'unknown-payment': 'That payment no longer exists.',
    'missing-name': 'Enter a name.',
    'duplicate-name': 'That name is already used (capitals and extra spaces do not count).',
    'invalid-currency': 'Choose a currency from the list.',
    'currency-locked': 'The home currency can be changed only while the group has no expenses or payments.',
    'invalid-date': 'Enter a real date.',
    'in-later-expense': 'This person is in an expense dated after that day.',
    'in-expenses': 'This person is in expenses, so they cannot be removed.',
    'in-payments': 'This person is in payments, so they cannot be removed.',
    'in-series': 'This person is in a repeating expense, so they cannot be removed.',
    'category-locked': 'The category Other cannot be renamed or deleted.',
    'missing-description': 'Enter a description.',
    'person-left': 'Someone in this expense had left the group before its date.',
    'missing-scope': 'Choose whether the change is for just this one or for later ones too.',
    'invalid-repeat': 'Choose weekly or monthly.',
    'invalid-until': 'The end date must be a real date on or after the first date.',
    'same-person': 'The payer and the receiver must be different people.',
    'invalid-backup': 'The content is not in the shape Tab saves.',
    'invalid-amount': 'Enter an amount above zero and at most 999,999,999.99.',
    'no-people': 'Choose at least one person.',
    'duplicate-person': 'Each person can appear only once.',
    'invalid-value':
      'Check the values: percentages above 0 and at most 100 with up to two decimals, parts whole numbers of 1 or more.',
    'sum-mismatch': 'The shares must add up exactly: amounts to the total, percentages to 100.',
    'no-lines': 'Add at least one receipt line.',
    'invalid-price': 'Each receipt line needs a price above zero.',
    'invalid-tax': 'Tax must be zero or a valid amount.',
    'invalid-tip': 'Tip must be zero or a valid amount.',
    'too-large': 'That amount is too large.',
    'invalid-rate': 'Enter a rate above zero with up to six decimals.',
    'amount-mismatch': 'The amount does not match the receipt total.',
    'missing-rate': 'Enter the exchange rate for this currency.',
    'payers-invalid-amount': 'Each amount paid must be a valid amount.',
    'payers-no-people': 'Choose at least one person who paid.',
    'payers-duplicate-person': 'Each person can pay only once in an expense.',
    'payers-invalid-value': 'Check the amounts paid.',
    'payers-sum-mismatch': 'The amounts paid must add up exactly to the expense amount.',
    'nothing-to-undo': 'Nothing to undo.',
    'nothing-to-redo': 'Nothing to redo.',
    'invalid-setting': 'That setting is not available.',
    'save-failed': 'Your last change was not saved.',
  } satisfies Record<ActionError, string>,
  log: {
    'create-group': (v: V) => `Created group “${v.name}” (${v.currency})`,
    'rename-group': (v: V) => `Renamed group “${v.from}” to “${v.to}”`,
    'set-group-currency': (v: V) => `Changed the home currency of “${v.group}” from ${v.from} to ${v.to}`,
    'delete-group': (v: V) => `Deleted group “${v.name}”`,
    'add-person': (v: V) => `Added ${v.name} to “${v.group}”`,
    'rename-person': (v: V) => `Renamed ${v.from} to ${v.to} in “${v.group}”`,
    'set-left': (v: V) => `Marked ${v.name} as left on ${v.date} in “${v.group}”`,
    'clear-left': (v: V) => `Cleared the leave date of ${v.name} in “${v.group}”`,
    'remove-person': (v: V) => `Removed ${v.name} from “${v.group}”`,
    'add-category': (v: V) => `Added category “${v.name}” to “${v.group}”`,
    'rename-category': (v: V) => `Renamed category “${v.from}” to “${v.to}” in “${v.group}”`,
    'delete-category': (v: V) => `Deleted category “${v.name}” from “${v.group}”`,
    'add-expense': (v: V) =>
      `Added expense “${v.description}”, ${v.amount} on ${v.date}${v.every ? `, repeating ${v.every}` : ''}, in “${v.group}”`,
    'edit-expense': (v: V) =>
      `Changed expense “${v.description}”, ${v.amount} on ${v.date}${v.scope ? ` (${v.scope})` : ''}, in “${v.group}”`,
    'delete-expense': (v: V) =>
      `Deleted expense “${v.description}”, ${v.amount} on ${v.date}${v.scope ? ` (${v.scope})` : ''}, from “${v.group}”`,
    'add-payment': (v: V) => `Recorded a payment from ${v.from} to ${v.to}, ${v.amount} on ${v.date}, in “${v.group}”`,
    'edit-payment': (v: V) => `Changed the payment from ${v.from} to ${v.to}, ${v.amount} on ${v.date}, in “${v.group}”`,
    'delete-payment': (v: V) => `Deleted the payment from ${v.from} to ${v.to}, ${v.amount} on ${v.date}, from “${v.group}”`,
    'replace-all': (v: V) => `Loaded a full backup with ${plural(Number(v.groups), 'group', 'groups')}, replacing all data`,
    'import-group': (v: V) =>
      `Loaded group “${v.name}” from a backup${v.mode === 'replace' ? ', replacing the old one' : v.mode === 'keep-both' ? ', keeping the old one too' : ''}`,
  } satisfies Record<DataAction['type'], (v: V) => string>,
}

export type Messages = typeof en

const es: Messages = {
  lang: 'es',
  appName: 'Tab',
  tagline: 'Dinero compartido en grupos, guardado en este navegador.',
  settings: 'Ajustes',
  language: 'Idioma',
  theme: 'Tema',
  themes: { system: 'Dispositivo', light: 'Claro', dark: 'Oscuro' },
  undo: 'Deshacer',
  redo: 'Rehacer',
  undoWhat: (what) => `Deshacer: ${what}`,
  redoWhat: (what) => `Rehacer: ${what}`,
  undone: (what) => `Se deshizo: ${what}`,
  redone: (what) => `Se rehízo: ${what}`,
  groups: 'Grupos',
  newGroup: 'Nuevo grupo',
  name: 'Nombre',
  homeCurrency: 'Moneda principal',
  createGroup: 'Crear grupo',
  created: (name) => `Grupo «${name}» creado.`,
  noGroups: 'Todavía no hay grupos',
  noGroupsHint: 'Crea un grupo para un viaje, una casa compartida o cualquier cosa que paguéis juntos.',
  groupSettings: 'Ajustes del grupo',
  groupName: 'Nombre del grupo',
  rename: 'Renombrar',
  renamed: (name) => `Grupo renombrado a «${name}».`,
  changeCurrency: 'Cambiar moneda',
  currencyChanged: (currency) => `Moneda principal cambiada a ${currency}.`,
  deleteGroup: 'Eliminar grupo',
  deleteTitle: (name) => `¿Eliminar «${name}»?`,
  deleteBody: 'También se eliminan sus personas, categorías, gastos y pagos. Puedes deshacerlo.',
  deleted: (name) => `Grupo «${name}» eliminado.`,
  cancel: 'Cancelar',
  delete: 'Eliminar',
  save: 'Guardar',
  add: 'Añadir',
  people: 'Personas',
  noPeople: 'Todavía no hay personas. Añade a todos los que pagan o comparten.',
  personName: 'Nombre de la persona',
  leftOn: (date) => `Se fue el ${date}`,
  markLeft: 'Marcar salida',
  changeLeft: 'Cambiar fecha de salida',
  clearLeft: 'Quitar fecha de salida',
  leaveDate: 'Fecha de salida',
  leaveTitle: (name) => `¿Cuándo se fue ${name}?`,
  leaveBody: 'Puede seguir en gastos hasta ese día, pero no después.',
  renamePerson: (name) => `Renombrar a ${name}`,
  remove: 'Quitar',
  removeTitle: (name) => `¿Quitar a ${name}?`,
  removeBody: 'Sale del grupo. Puedes deshacerlo.',
  personAdded: (name) => `Se añadió a ${name}.`,
  personRenamed: (name) => `Ahora se llama ${name}.`,
  personLeft: (name, date) => `${name} se fue el ${date}.`,
  leaveCleared: (name) => `Se quitó la fecha de salida de ${name}.`,
  personRemoved: (name) => `${name} ya no está en el grupo.`,
  categoryList: 'Categorías',
  categoryName: 'Nombre de la categoría',
  renameCategory: (name) => `Renombrar la categoría «${name}»`,
  deleteCategory: (name) => `¿Eliminar la categoría «${name}»?`,
  deleteCategoryBody: (other) => `Sus gastos pasan a ${other}. Puedes deshacerlo.`,
  otherLocked: (other) => `${other} no se puede renombrar ni eliminar: los gastos de las categorías eliminadas pasan aquí.`,
  categoryAdded: (name) => `Categoría «${name}» añadida.`,
  categoryRenamed: (name) => `Categoría renombrada a «${name}».`,
  categoryDeleted: (name) => `Categoría «${name}» eliminada.`,
  expenses: 'Gastos',
  addExpense: 'Añadir gasto',
  editExpense: 'Editar gasto',
  edit: 'Editar',
  noExpenses: 'Todavía no hay gastos.',
  needPeople: 'Primero añade personas: cada gasto necesita alguien que pague y alguien que lo comparta.',
  description: 'Descripción',
  date: 'Fecha',
  category: 'Categoría',
  amount: 'Importe',
  currency: 'Moneda',
  rateLabel: (from, to) => `1 ${from} = ? ${to}`,
  inHome: (amount) => `En la moneda principal: ${amount}`,
  leftBefore: (names) => `No aparecen porque se fueron antes de esta fecha: ${names}.`,
  paidBy: 'Pagado por',
  whoPaid: 'Quién pagó',
  severalPayers: 'Pagaron varias personas',
  howToShare: 'Cómo se reparte',
  splits: { even: 'A partes iguales', exact: 'Importes exactos', percent: 'Porcentajes', parts: 'Partes' },
  sharesLegend: {
    even: 'Quién comparte',
    exact: 'Importe de cada persona',
    percent: 'Porcentaje de cada persona',
    parts: 'Partes de cada persona',
  },
  blankHint: 'Deja en blanco a quien no participe.',
  leftToAssign: (x) => `Falta por asignar: ${x}`,
  overBy: (x) => `Sobra: ${x}`,
  allAssigned: 'Todo asignado.',
  amountFrom: 'Indica el importe como',
  oneAmount: 'Un importe',
  receipt: 'Recibo',
  receiptLines: 'Líneas del recibo',
  line: (n) => `Línea ${n}`,
  item: 'Artículo',
  price: 'Precio',
  sharedBy: 'Lo comparten',
  addLine: 'Añadir línea',
  removeLine: (n) => `Quitar línea ${n}`,
  tax: 'Impuestos',
  tip: 'Propina',
  extrasHint: 'Déjalo en blanco si no hay. Cada uno se reparte en proporción a lo que cuestan las líneas de cada persona.',
  receiptAmount: (x) => `Importe (líneas + impuestos + propina): ${x}`,
  eachShare: 'Parte de cada persona',
  receiptSummary: (n) => `Recibo, ${plural(n, 'línea', 'líneas')}`,
  receiptLine: (name, price, people) => `${name}: ${price}, ${people}`,
  paidByList: (list) => `Pagado por ${list}`,
  sharesList: (list) => `Reparto: ${list}`,
  repeat: 'Repetir',
  repeatChoices: { never: 'Nunca', week: 'Cada semana', month: 'Cada mes' },
  endDate: 'Fecha de fin (opcional)',
  repeatHint:
    'La primera copia es en la fecha de arriba. Las copias hasta hoy aparecen ahora; las siguientes aparecen en su día. Cada mes en los días 29–31 usa el último día de los meses más cortos. Deja la fecha de fin en blanco para repetir siempre.',
  repeats: (every, until) => `Se repite cada ${every === 'week' ? 'semana' : 'mes'}${until ? ` hasta el ${until}` : ''}`,
  changeWhich: 'Este gasto se repite. ¿Cambiar solo este, o este y todos los siguientes?',
  deleteWhich: 'Este gasto se repite. ¿Eliminar solo este, o este y todos los siguientes? Puedes deshacerlo.',
  justThisOne: 'Solo este',
  thisAndLater: 'Este y todos los siguientes',
  deleteExpense: (d) => `¿Eliminar el gasto «${d}»?`,
  deleteExpenseBody: 'Puedes deshacerlo.',
  expenseAdded: (d) => `Gasto «${d}» añadido.`,
  expenseSaved: (d) => `Gasto «${d}» guardado.`,
  expenseDeleted: (d) => `Gasto «${d}» eliminado.`,
  searchFilters: 'Búsqueda y filtros',
  search: 'Buscar',
  searchHint: 'Descripción o línea del recibo; no cuentan mayúsculas ni tildes.',
  person: 'Persona',
  everyone: 'Todos',
  allCategories: 'Todas',
  from: 'Desde',
  to: 'Hasta',
  clearFilters: 'Quitar filtros',
  listed: (n, total) => `${plural(n, 'gasto', 'gastos')}, total ${total}`,
  noMatches: 'Ningún gasto coincide con estos filtros.',
  notCounted: (n) =>
    n === 1
      ? '1 gasto queda fuera de los totales porque tiene un problema. Edítalo o elimínalo.'
      : `${n} gastos quedan fuera de los totales porque tienen un problema. Edítalos o elimínalos.`,
  summary: 'Resumen',
  byCategory: 'Gasto por categoría',
  byMonth: 'Gasto por mes',
  month: 'Mes',
  total: 'Total',
  balances: 'Saldos',
  owes: (x) => `debe ${x}`,
  isOwed: (x) => `le deben ${x}`,
  isEven: 'está en paz',
  balancesError: (description, reason) =>
    `No se pueden calcular los saldos: el gasto «${description}» tiene un problema. ${reason} Edita o elimina ese gasto.`,
  settleUp: 'Saldar cuentas',
  settleHint: 'Marcar como pagado registra el pago con la fecha de hoy. Puedes deshacerlo.',
  allEven: 'Todos están en paz.',
  pays: (from, to, x) => `${from} paga a ${to} ${x}`,
  markPaid: 'Marcar como pagado',
  payments: 'Pagos',
  noPayments: 'Todavía no hay pagos.',
  needTwoPeople: 'Añade al menos dos personas para registrar un pago.',
  recordPayment: 'Registrar pago',
  editPayment: 'Editar pago',
  paidTo: 'Pagado a',
  amountIn: (currency) => `Importe (${currency})`,
  paymentRow: (from, to) => `${from} pagó a ${to}`,
  deletePayment: (from, to) => `¿Eliminar el pago de ${from} a ${to}?`,
  deletePaymentBody: 'Puedes deshacerlo.',
  paymentAdded: (from, to, x) => `Pago de ${from} a ${to}, ${x}, registrado.`,
  paymentSaved: (from, to, x) => `Pago de ${from} a ${to}, ${x}, guardado.`,
  paymentDeleted: (from, to, x) => `Pago de ${from} a ${to}, ${x}, eliminado.`,
  backup: 'Copia de seguridad',
  backupHint: 'Todo se guarda solo en este navegador. Guarda una copia en un archivo para no perderla o para llevarla a otro dispositivo.',
  saveBackup: 'Guardar una copia de todo',
  loadBackup: 'Cargar una copia',
  saveGroupBackup: 'Guardar una copia de este grupo',
  exportCsv: 'Exportar los gastos a una hoja de cálculo (CSV)',
  fileSaved: (file) => `Guardado como ${file}.`,
  replaceAllTitle: '¿Reemplazar todos los datos?',
  replaceAllBody: (now, next) =>
    `Ahora tienes ${plural(now, 'grupo', 'grupos')}; la copia tiene ${plural(next, 'grupo', 'grupos')}. Todo se reemplaza por la copia. Puedes deshacerlo.`,
  replaceAll: 'Reemplazar todo',
  allReplaced: (n) => `Datos reemplazados por la copia: ${plural(n, 'grupo', 'grupos')}.`,
  clashTitle: (name) => `Ya existe un grupo llamado «${name}»`,
  clashBody: '¿Lo reemplazas por el de la copia o te quedas con los dos? Si te quedas con los dos, el nuevo lleva un número tras su nombre. Puedes deshacerlo.',
  replaceGroup: 'Reemplazarlo',
  keepBoth: 'Quedarme con los dos',
  groupLoaded: (name) => `Grupo «${name}» cargado de la copia.`,
  backupErrors: {
    'too-large': 'Este archivo es demasiado grande para ser una copia de Tab (más de 5 MB). No se ha cambiado nada.',
    unreadable: 'No se pudo leer este archivo. No se ha cambiado nada.',
    'not-json': 'Este archivo no es una copia de Tab: no es JSON. No se ha cambiado nada.',
    'not-backup': 'Este archivo no es una copia de Tab. No se ha cambiado nada.',
    'newer-version': 'Esta copia es de una versión más nueva de Tab, así que no se puede cargar aquí. No se ha cambiado nada.',
    'invalid-content': 'Esta copia está dañada. No se ha cambiado nada.',
  },
  inGroup: (name) => `grupo «${name}»`,
  backupItem: {
    people: (name) => `persona «${name}»`,
    categories: (name) => `categoría «${name}»`,
    expenses: (name) => `gasto «${name}»`,
    series: (name) => `gasto que se repite «${name}»`,
    payments: (n) => `pago ${n}`,
  },
  backupProblem: (where, reason) => `Esta copia está dañada (${where}): ${reason} No se ha cambiado nada.`,
  csv: {
    date: 'Fecha',
    description: 'Descripción',
    category: 'Categoría',
    amount: 'Importe',
    currency: 'Moneda',
    rate: 'Tipo de cambio',
    home: (currency) => `Importe en ${currency}`,
    paidBy: 'Pagado por',
    share: (name, currency) => `Parte de ${name} (${currency})`,
  },
  history: 'Historial',
  noHistory: 'Todavía no hay cambios.',
  saveFailed:
    'Tu último cambio no se ha guardado: el almacenamiento de este navegador está lleno o bloqueado. Sigue en pantalla, pero se perderá al recargar o cerrar la página.',
  dismiss: 'Cerrar',
  recovered:
    'Tus datos guardados no se pudieron leer, así que Tab empezó vacío. Los datos anteriores se conservaron en este navegador: descárgalos para guardar una copia.',
  downloadRecovered: 'Descargar los datos anteriores',
  dateHint: 'dd/mm/aaaa',
  categories: { food: 'Comida', travel: 'Viajes', housing: 'Vivienda', fun: 'Ocio', other: 'Otros' },
  every: { week: 'cada semana', month: 'cada mes' },
  scope: { this: 'solo este', 'this-and-later': 'este y los siguientes' },
  usedIn: (c) =>
    'Aparece en: ' +
    [
      c.expenses && plural(c.expenses, 'gasto', 'gastos'),
      c.payments && plural(c.payments, 'pago', 'pagos'),
      c.series && plural(c.series, 'gasto que se repite', 'gastos que se repiten'),
    ]
      .filter(Boolean)
      .join(', ') +
    '.',
  dateError: { empty: 'Escribe una fecha.', 'invalid-date': 'Escribe una fecha válida como dd/mm/aaaa.' },
  numberError: (code, kind) => {
    switch (code) {
      case 'empty':
        return 'Escribe un número.'
      case 'invalid':
        return 'Escribe un número como 1.234,56.'
      case 'zero':
        return 'Escribe un número mayor que cero.'
      case 'negative':
        return 'No se admiten números negativos.'
      case 'too-many-decimals':
        return DECIMALS[kind] === 0 ? 'Escribe un número entero.' : `Usa como máximo ${DECIMALS[kind]} decimales.`
      case 'too-large':
        return kind === 'percent' ? 'Escribe como máximo 100.' : 'Ese número es demasiado grande.'
    }
  },
  errors: {
    'unknown-group': 'Ese grupo ya no existe.',
    'unknown-person': 'Esa persona ya no está en el grupo.',
    'unknown-category': 'Esa categoría ya no existe.',
    'unknown-expense': 'Ese gasto ya no existe.',
    'unknown-payment': 'Ese pago ya no existe.',
    'missing-name': 'Escribe un nombre.',
    'duplicate-name': 'Ese nombre ya está en uso (no cuentan las mayúsculas ni los espacios de más).',
    'invalid-currency': 'Elige una moneda de la lista.',
    'currency-locked': 'La moneda principal solo se puede cambiar mientras el grupo no tenga gastos ni pagos.',
    'invalid-date': 'Escribe una fecha válida.',
    'in-later-expense': 'Esta persona está en un gasto con fecha posterior a ese día.',
    'in-expenses': 'Esta persona está en gastos, así que no se puede quitar.',
    'in-payments': 'Esta persona está en pagos, así que no se puede quitar.',
    'in-series': 'Esta persona está en un gasto que se repite, así que no se puede quitar.',
    'category-locked': 'La categoría Otros no se puede renombrar ni eliminar.',
    'missing-description': 'Escribe una descripción.',
    'person-left': 'Alguien de este gasto ya había dejado el grupo antes de su fecha.',
    'missing-scope': 'Elige si el cambio es solo para este o también para los siguientes.',
    'invalid-repeat': 'Elige cada semana o cada mes.',
    'invalid-until': 'La fecha de fin debe ser una fecha válida igual o posterior a la primera.',
    'same-person': 'Quien paga y quien recibe deben ser personas distintas.',
    'invalid-backup': 'El contenido no tiene la forma en que Tab guarda los datos.',
    'invalid-amount': 'Escribe un importe mayor que cero y como máximo 999.999.999,99.',
    'no-people': 'Elige al menos una persona.',
    'duplicate-person': 'Cada persona solo puede aparecer una vez.',
    'invalid-value':
      'Revisa los valores: porcentajes mayores que 0 y como máximo 100 con hasta dos decimales, partes en números enteros de 1 o más.',
    'sum-mismatch': 'Las partes deben sumar exactamente: los importes, el total; los porcentajes, 100.',
    'no-lines': 'Añade al menos una línea al recibo.',
    'invalid-price': 'Cada línea del recibo necesita un precio mayor que cero.',
    'invalid-tax': 'El impuesto debe ser cero o un importe válido.',
    'invalid-tip': 'La propina debe ser cero o un importe válido.',
    'too-large': 'Ese importe es demasiado grande.',
    'invalid-rate': 'Escribe un tipo de cambio mayor que cero con hasta seis decimales.',
    'amount-mismatch': 'El importe no coincide con el total del recibo.',
    'missing-rate': 'Escribe el tipo de cambio de esta moneda.',
    'payers-invalid-amount': 'Cada importe pagado debe ser un importe válido.',
    'payers-no-people': 'Elige al menos una persona que haya pagado.',
    'payers-duplicate-person': 'Cada persona solo puede pagar una vez en un gasto.',
    'payers-invalid-value': 'Revisa los importes pagados.',
    'payers-sum-mismatch': 'Los importes pagados deben sumar exactamente el importe del gasto.',
    'nothing-to-undo': 'No hay nada que deshacer.',
    'nothing-to-redo': 'No hay nada que rehacer.',
    'invalid-setting': 'Ese ajuste no está disponible.',
    'save-failed': 'Tu último cambio no se ha guardado.',
  },
  log: {
    'create-group': (v) => `Se creó el grupo «${v.name}» (${v.currency})`,
    'rename-group': (v) => `Se renombró el grupo «${v.from}» a «${v.to}»`,
    'set-group-currency': (v) => `Se cambió la moneda principal de «${v.group}» de ${v.from} a ${v.to}`,
    'delete-group': (v) => `Se eliminó el grupo «${v.name}»`,
    'add-person': (v) => `Se añadió a ${v.name} en «${v.group}»`,
    'rename-person': (v) => `Se renombró a ${v.from} como ${v.to} en «${v.group}»`,
    'set-left': (v) => `Se marcó que ${v.name} se fue el ${v.date} en «${v.group}»`,
    'clear-left': (v) => `Se quitó la fecha de salida de ${v.name} en «${v.group}»`,
    'remove-person': (v) => `Se quitó a ${v.name} de «${v.group}»`,
    'add-category': (v) => `Se añadió la categoría «${v.name}» en «${v.group}»`,
    'rename-category': (v) => `Se renombró la categoría «${v.from}» a «${v.to}» en «${v.group}»`,
    'delete-category': (v) => `Se eliminó la categoría «${v.name}» de «${v.group}»`,
    'add-expense': (v) =>
      `Se añadió el gasto «${v.description}», ${v.amount} el ${v.date}${v.every ? `, se repite ${v.every}` : ''}, en «${v.group}»`,
    'edit-expense': (v) =>
      `Se cambió el gasto «${v.description}», ${v.amount} el ${v.date}${v.scope ? ` (${v.scope})` : ''}, en «${v.group}»`,
    'delete-expense': (v) =>
      `Se eliminó el gasto «${v.description}», ${v.amount} el ${v.date}${v.scope ? ` (${v.scope})` : ''}, de «${v.group}»`,
    'add-payment': (v) => `Se registró un pago de ${v.from} a ${v.to}, ${v.amount} el ${v.date}, en «${v.group}»`,
    'edit-payment': (v) => `Se cambió el pago de ${v.from} a ${v.to}, ${v.amount} el ${v.date}, en «${v.group}»`,
    'delete-payment': (v) => `Se eliminó el pago de ${v.from} a ${v.to}, ${v.amount} el ${v.date}, de «${v.group}»`,
    'replace-all': (v) => `Se cargó una copia completa con ${plural(Number(v.groups), 'grupo', 'grupos')}, que reemplazó todos los datos`,
    'import-group': (v) =>
      `Se cargó el grupo «${v.name}» de una copia${v.mode === 'replace' ? ', que reemplazó al anterior' : v.mode === 'keep-both' ? ', conservando también el anterior' : ''}`,
  },
}

export const MESSAGES: Record<Language, Messages> = { en, es }

/** The language the app shows when it lags the saved one: a change from another window waits for open dialogs. */
export const ShownLanguage = createContext<Language | null>(null)

/** The messages for the shown language. Every visible text comes from here. */
export function useT(): Messages {
  const shown = useContext(ShownLanguage)
  const saved = useAppState().settings.language
  return MESSAGES[shown ?? saved]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** `2026-12-07` as `12/07/2026` (en) or `07/12/2026` (es). */
export function formatDate(date: IsoDate, lang: Language): string {
  const [y, m, d] = date.split('-')
  return lang === 'es' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`
}

/** A `YYYY-MM` month in words: `December 2026` (en), `diciembre de 2026` (es). */
export function formatMonth(month: string, lang: Language): string {
  const [y, m] = month.split('-').map(Number)
  // UTC both ways, so the device's time zone cannot move it into another month.
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    Date.UTC(y, m - 1, 1),
  )
}

/** Hundredths of a percent as a percentage in the language, e.g. 3334 as `33.34%` (en) or `33,34 %` (es). */
export const formatPercent = (hundredths: number, lang: Language): string =>
  new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-US', { style: 'percent', maximumFractionDigits: 2 }).format(hundredths / 100_00)

/** Text typed in the language's order (en month/day/year, es day/month/year; `/`, `-` or `.` between) as an IsoDate. */
export function parseDate(text: string, lang: Language): Result<IsoDate, DateError> {
  const s = text.trim()
  if (!s) return { ok: false, error: 'empty' }
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
  if (!match) return { ok: false, error: 'invalid-date' }
  const [a, b] = [Number(match[1]), Number(match[2])]
  const [m, d] = lang === 'es' ? [b, a] : [a, b]
  const iso = `${match[3]}-${pad(m)}-${pad(d)}`
  return isUsableDate(iso) ? { ok: true, value: iso } : { ok: false, error: 'invalid-date' }
}

/** A moment (ms since the epoch) as local date and time in the language's order. */
export const formatTime = (time: number, lang: Language): string =>
  new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(time)

/** A refusal's message, with where a person still appears when the refusal has counts. */
export function errorText(t: Messages, refusal: { error: ActionError; counts?: Counts }): string {
  const text = t.errors[refusal.error] ?? refusal.error
  return refusal.counts ? `${text} ${t.usedIn(refusal.counts)}` : text
}

/** A category's name as shown: a starting one in the current language until it is renamed. */
export const categoryName = (t: Messages, category: Category): string =>
  category.builtin ? t.categories[category.builtin] : category.name

const isCurrency = (c: unknown): c is Currency => (CURRENCIES as readonly unknown[]).includes(c)

/** A history entry (or undo/redo label) in words. Unknown codes, from a newer version, show as the code. */
export function describe(t: Messages, { code, params }: LogEntry): string {
  if (code === 'undo' || code === 'redo') {
    const inner = describe(t, { code: String(params.action), params })
    return code === 'undo' ? t.undone(inner) : t.redone(inner)
  }
  const log = t.log[code as keyof Messages['log']]
  if (!log) return code
  const v: V = Object.fromEntries(Object.entries(params).map(([k, x]) => [k, String(x)]))
  if (typeof params.amount === 'number' && isCurrency(params.currency)) v.amount = formatAmount(params.amount, params.currency, t.lang)
  if (typeof params.date === 'string' && isValidDate(params.date)) v.date = formatDate(params.date, t.lang)
  const builtin = t.categories[params.key as BuiltinCategory]
  if (builtin) v['from' in params ? 'from' : 'name'] = builtin
  if (params.every) v.every = t.every[params.every] ?? v.every
  if (params.scope) v.scope = t.scope[params.scope] ?? v.scope
  return log(v)
}
