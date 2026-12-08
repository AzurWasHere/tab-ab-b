import { describe, formatTime, useT } from './i18n'
import { useAppState } from './state/store'

/** Every change, newest first, with its time. Collapsed by default: it can hold 500 entries. */
export function History() {
  const { history } = useAppState()
  const t = useT()
  return (
    <section className="panel history" aria-label={t.history}>
      <details>
        <summary>
          {t.history} ({history.length})
        </summary>
        {history.length === 0 ? (
          <p className="muted">{t.noHistory}</p>
        ) : (
          <ol className="history-list">
            {history.map((entry, i) => (
              <li key={`${entry.time}-${i}`}>
                <time dateTime={new Date(entry.time).toISOString()}>{formatTime(entry.time, t.lang)}</time>
                <span>{describe(t, entry)}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </section>
  )
}
