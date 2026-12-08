import { useRef, useState } from 'react'
import { useAnnounce, useChange } from './act'
import { Dialog } from './components/Dialog'
import { NameForm } from './components/NameForm'
import { normalizeName } from './domain/names'
import { categoryName, errorText, useT } from './i18n'
import type { Category, Group, Id } from './state/model'

/** The group's categories in creation order: add, rename and delete (expenses move to Other). Other itself is fixed. */
export function Categories({ group }: { group: Group }) {
  const t = useT()
  const change = useChange()
  const announce = useAnnounce()
  const [editing, setEditing] = useState<{ id: Id; mode: 'rename' | 'delete' }>()
  const addInput = useRef<HTMLInputElement>(null)
  const category = editing && group.categories.find((c) => c.id === editing.id)
  const otherName = t.categories.other // Other is never renamed.
  const close = () => setEditing(undefined)

  const remove = (c: Category) => {
    const refusal = change({ type: 'delete-category', group: group.id, id: c.id }, t.categoryDeleted(categoryName(t, c)))
    close()
    if (refusal) announce(errorText(t, refusal))
  }

  const title = category && (editing.mode === 'rename' ? t.renameCategory : t.deleteCategory)(categoryName(t, category))

  return (
    <div className="stack">
      <ul className="rows">
        {group.categories.map((c) => (
          <li key={c.id}>
            <div className="row-text">
              <span id={`category-${c.id}`} className="row-name">
                {categoryName(t, c)}
              </span>
              {c.builtin === 'other' && <span className="muted">{t.otherLocked(otherName)}</span>}
            </div>
            {c.builtin !== 'other' && (
              <div className="row-actions">
                <button type="button" aria-describedby={`category-${c.id}`} onClick={() => setEditing({ id: c.id, mode: 'rename' })}>
                  {t.rename}
                </button>
                <button type="button" aria-describedby={`category-${c.id}`} onClick={() => setEditing({ id: c.id, mode: 'delete' })}>
                  {t.delete}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <NameForm
        label={t.categoryName}
        submitLabel={t.add}
        inputRef={addInput}
        onSubmit={(name) => change({ type: 'add-category', group: group.id, name }, t.categoryAdded(normalizeName(name)))}
      />
      <Dialog open={!!category} title={title ?? ''} onClose={close} fallbackFocus={() => addInput.current}>
        {category && editing.mode === 'rename' && (
          <NameForm
            label={t.name}
            submitLabel={t.save}
            initial={categoryName(t, category)}
            onCancel={close}
            onSubmit={(name) => {
              const refusal = change(
                { type: 'rename-category', group: group.id, id: category.id, name },
                t.categoryRenamed(normalizeName(name)),
              )
              if (!refusal) close()
              return refusal
            }}
          />
        )}
        {category && editing.mode === 'delete' && (
          <>
            <p>{t.deleteCategoryBody(otherName)}</p>
            <div className="actions">
              <button type="button" onClick={close}>
                {t.cancel}
              </button>
              <button type="button" className="danger" onClick={() => remove(category)}>
                {t.delete}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  )
}
