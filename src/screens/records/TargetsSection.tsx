import { useState } from 'react'
import { useTargetViews } from '../../data/hooks'
import { removeTarget, updateTarget } from '../../data/repositories/targetRepo'
import { formatGap, formatTargetValue, subjectLabel, type TargetView } from '../../data/targetViews'
import { addDays } from '../../engine/dates'
import { ELIGIBLE_EXERCISES, ELIGIBLE_TESTS, TARGET_GROUP_LABELS, type TargetGroup } from '../../reference/targets/eligible'
import { dateLong } from '../../lib/format'
import { subjectKey, type TargetSubject } from '../../types/target'
import { ManualResultForm, ProposalCard, TargetForm } from './TargetEditor'

/** Choix possibles, rangés en bas du corps, haut du corps, vitesse et explosivité. */
const CHOICES: { group: TargetGroup; subjects: TargetSubject[] }[] = [
  { group: 'bas', subjects: ELIGIBLE_EXERCISES.filter((e) => e.group === 'bas').map((e) => ({ kind: 'exercise', exerciseId: e.exerciseId })) },
  { group: 'haut', subjects: ELIGIBLE_EXERCISES.filter((e) => e.group === 'haut').map((e) => ({ kind: 'exercise', exerciseId: e.exerciseId })) },
  {
    group: 'vitesse',
    subjects: [
      ...ELIGIBLE_EXERCISES.filter((e) => e.group === 'vitesse').map((e): TargetSubject => ({ kind: 'exercise', exerciseId: e.exerciseId })),
      ...ELIGIBLE_TESTS.map((test): TargetSubject => ({ kind: 'test', test })),
    ],
  },
]

function weeksLeft(days: number): string {
  const w = Math.max(0, Math.round(days / 7))
  return `${w} semaine${w > 1 ? 's' : ''}`
}

function TargetLine({ view }: { view: TargetView }) {
  const [mode, setMode] = useState<'view' | 'edit' | 'result' | 'delete'>('view')
  const { target, progress, label } = view
  const value = (v: number) => formatTargetValue(target.subject, v, view.bodyweightKg)
  return (
    <li className="card target-line">
      <p className="card__title">
        {label} · {value(target.targetValue)} · {dateLong(target.dueDate)}
      </p>
      <div
        className="progress"
        role="progressbar"
        aria-label={`Progression : ${label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
      >
        <span className="progress__bar" style={{ width: `${progress.percent}%` }} />
      </div>
      <p className="meta">
        {progress.percent} %{progress.best !== null ? ` · niveau actuel ${value(progress.best)}` : ''}
      </p>
      {progress.state === 'en-cours' ? (
        <p>
          Il te reste {formatGap(target.subject, progress.remaining)} · {weeksLeft(progress.daysLeft)}
        </p>
      ) : null}
      {progress.state === 'en-pause' ? (
        <p className="banner banner--warn">Objectif en pause : blessure active sur cette zone. Demande l’avis d’un médecin ou d’un kiné avant de reprendre.</p>
      ) : null}
      {progress.state === 'echu' ? (
        <div>
          <p>Pas encore atteint : tu peux prolonger ou ajuster la valeur.</p>
          <div className="form-actions">
            <button type="button" className="btn btn--small" onClick={() => void updateTarget(target.id, { dueDate: addDays(target.dueDate, 28) })}>
              Prolonger de 4 semaines
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setMode('edit')}>
              Ajuster
            </button>
          </div>
        </div>
      ) : null}
      {target.subject.kind === 'exercise' ? (
        <p className="muted">
          {view.sessionsDone} séance{view.sessionsDone > 1 ? 's' : ''} avec cet exercice depuis le début de l’objectif
        </p>
      ) : null}
      {mode === 'edit' ? (
        <TargetForm subject={target.subject} bodyweightKg={view.bodyweightKg} startValue={target.startValue} existing={target} onDone={() => setMode('view')} />
      ) : mode === 'result' ? (
        <ManualResultForm target={target} onDone={() => setMode('view')} />
      ) : mode === 'delete' ? (
        <div className="form-actions" role="group" aria-label="Confirmer la suppression">
          <p>Supprimer cet objectif et ses résultats ajoutés à la main ?</p>
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setMode('view')}>
            Garder
          </button>
          <button type="button" className="btn btn--small" onClick={() => void removeTarget(target.id)}>
            Oui, supprimer
          </button>
        </div>
      ) : (
        <div className="form-actions">
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setMode('edit')}>
            Modifier
          </button>
          {target.subject.kind === 'exercise' ? (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setMode('result')}>
              Ajouter un résultat
            </button>
          ) : null}
          <button type="button" className="btn btn--ghost btn--small" onClick={() => setMode('delete')}>
            Supprimer
          </button>
        </div>
      )}
    </li>
  )
}

/** Objectifs chiffrés : choix des exercices selon ses préférences, propositions, progression et historique. */
export default function TargetsSection() {
  const views = useTargetViews()
  const [choosing, setChoosing] = useState(false)
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState<TargetSubject[]>([])
  if (views === undefined) return null
  const active = views.filter((v) => v.target.achievedAt === null)
  const achieved = views.filter((v) => v.target.achievedAt !== null)
  const activeKeys = new Set(active.map((v) => subjectKey(v.target.subject)))

  function toggle(key: string) {
    const next = new Set(checked)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setChecked(next)
  }

  function validate() {
    const all = CHOICES.flatMap((c) => c.subjects)
    setPending(all.filter((s) => checked.has(subjectKey(s)) && !activeKeys.has(subjectKey(s))))
    setChecked(new Set())
    setChoosing(false)
  }

  return (
    <section aria-labelledby="h-mes-objectifs" className="targets">
      <h2 id="h-mes-objectifs">Mes objectifs</h2>
      {active.length === 0 && pending.length === 0 ? (
        <p className="muted">Choisis les exercices qui comptent pour toi : on te propose un objectif réaliste pour chacun.</p>
      ) : null}
      <ul className="objective-list">
        {active.map((v) => (
          <TargetLine key={v.target.id} view={v} />
        ))}
      </ul>
      {pending.map((s) => (
        <ProposalCard key={subjectKey(s)} subject={s} onDone={() => setPending((p) => p.filter((x) => subjectKey(x) !== subjectKey(s)))} />
      ))}
      {choosing ? (
        <div className="card target-chooser">
          {CHOICES.map((c) => (
            <fieldset key={c.group} className="field-group">
              <legend>{TARGET_GROUP_LABELS[c.group]}</legend>
              {c.subjects.map((s) => {
                const key = subjectKey(s)
                const already = activeKeys.has(key)
                return (
                  <label key={key} className={`choice${checked.has(key) || already ? ' choice--selected' : ''}`}>
                    <input type="checkbox" checked={checked.has(key) || already} disabled={already} onChange={() => toggle(key)} />
                    <span className="choice__label">{subjectLabel(s)}</span>
                  </label>
                )
              })}
            </fieldset>
          ))}
          <div className="form-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setChoosing(false)}>
              Annuler
            </button>
            <button type="button" className="btn" onClick={validate}>
              Valider
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn--ghost" onClick={() => setChoosing(true)}>
          Choisir mes exercices
        </button>
      )}
      {achieved.length > 0 ? (
        <details className="target-history">
          <summary>Objectifs atteints ({achieved.length})</summary>
          <ul>
            {achieved.map((v) => (
              <li key={v.target.id}>
                ✓ {v.label} · {formatTargetValue(v.target.subject, v.target.targetValue, v.bodyweightKg)}
                {!activeKeys.has(subjectKey(v.target.subject)) && !pending.some((p) => subjectKey(p) === subjectKey(v.target.subject)) ? (
                  <button type="button" className="btn btn--ghost btn--small" onClick={() => setPending((p) => [...p, v.target.subject])}>
                    Objectif suivant
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
