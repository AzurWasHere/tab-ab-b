import { useRef, useState, type FormEvent } from 'react'
import { canRemovePerson, validateName, type Person, type TabState } from './tab/index.ts'

type Props = { tab: TabState; onChange: (next: TabState) => void }

export function People({ tab, onChange }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [blockedId, setBlockedId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Recomputed each render so the reason stays true after expenses change.
  const blocked = blockedId ? canRemovePerson(tab, blockedId) : null

  function add(event: FormEvent) {
    event.preventDefault()
    const result = validateName(name, tab.people)
    if (!result.ok) {
      setError(result.error)
      inputRef.current?.focus()
      return
    }
    onChange({ ...tab, people: [...tab.people, { id: crypto.randomUUID(), name: result.value }] })
    setName('')
    setError(null)
  }

  function remove(person: Person) {
    setBlockedId(person.id)
    if (!canRemovePerson(tab, person.id).ok) return
    onChange({ ...tab, people: tab.people.filter((p) => p.id !== person.id) })
    headingRef.current?.focus()
  }

  return (
    <section aria-labelledby="people-heading">
      <h2 id="people-heading" ref={headingRef} tabIndex={-1}>
        People
      </h2>
      <form onSubmit={add} noValidate>
        <label htmlFor="person-name">Name</label>
        <div className="row">
          <input
            id="person-name"
            ref={inputRef}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'person-name-error' : undefined}
          />
          <button type="submit">Add person</button>
        </div>
        {error && (
          <p id="person-name-error" className="error" role="alert">
            {error}
          </p>
        )}
      </form>
      {tab.people.length === 0 ? (
        <p className="empty">No one yet. Add everyone who shares costs.</p>
      ) : (
        <ul className="list">
          {tab.people.map((person) => (
            <li key={person.id}>
              <div className="item-row">
                <span className="item-title">{person.name}</span>
                <button type="button" className="small" onClick={() => remove(person)}>
                  Remove<span className="visually-hidden"> {person.name}</span>
                </button>
              </div>
              {blockedId === person.id && blocked && !blocked.ok && (
                <p className="error" role="alert">
                  {blocked.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
