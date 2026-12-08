import { DateInput } from './components/DateInput'
import { Field } from './components/Field'
import { compareByName } from './domain/shares'
import type { FilterForm } from './expense-search'
import { categoryName, useT } from './i18n'
import type { Group } from './state/model'

interface ExpenseFiltersProps {
  group: Group
  form: FilterForm
  onChange: (patch: Partial<FilterForm>) => void
  onClear: () => void
}

/**
 * Search text, person, category and an inclusive date range for the expense list, with "Clear filters".
 * A date that does not parse filters nothing; its field says why once it loses focus.
 */
export function ExpenseFiltersForm({ group, form, onChange, onClear }: ExpenseFiltersProps) {
  const t = useT()
  return (
    <form role="search" aria-label={t.searchFilters} className="stack" onSubmit={(e) => e.preventDefault()}>
      <Field label={t.search} hint={t.searchHint}>
        {(control) => <input {...control} type="search" autoComplete="off" value={form.text} onChange={(e) => onChange({ text: e.target.value })} />}
      </Field>
      <div className="form-row">
        <Field label={t.person}>
          {(control) => (
            <select {...control} value={form.person} onChange={(e) => onChange({ person: e.target.value })}>
              <option value="">{t.everyone}</option>
              {[...group.people].sort(compareByName).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t.category}>
          {(control) => (
            <select {...control} value={form.category} onChange={(e) => onChange({ category: e.target.value })}>
              <option value="">{t.allCategories}</option>
              {group.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryName(t, c)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className="form-row">
        <DateInput label={t.from} value={form.fromText} onChange={(fromText, d) => onChange({ fromText, from: d.ok ? d.value : undefined })} />
        <DateInput label={t.to} value={form.toText} onChange={(toText, d) => onChange({ toText, to: d.ok ? d.value : undefined })} />
      </div>
      <div>
        <button type="button" onClick={onClear}>
          {t.clearFilters}
        </button>
      </div>
    </form>
  )
}
