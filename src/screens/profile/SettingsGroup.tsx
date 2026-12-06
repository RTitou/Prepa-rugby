import type { ReactNode } from 'react'

/**
 * Section repliable des réglages : le titre et un résumé d'une ligne, le contenu au toucher. Une seule section ouverte à la fois
 * (attribut `name` partagé), pour garder l'écran court.
 */
export default function SettingsGroup({ id, title, summary, children }: { id: string; title: string; summary?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="settings__section">
      <details className="settings__group" name="reglages">
        <summary className="settings__summary">
          <h2 id={id}>{title}</h2>
          {summary ? <span className="settings__value">{summary}</span> : null}
        </summary>
        <div className="settings__body">{children}</div>
      </details>
    </section>
  )
}
