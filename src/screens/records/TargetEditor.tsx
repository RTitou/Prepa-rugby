import { useEffect, useState, type FormEvent } from 'react'
import { todayLocal } from '../../data/ids'
import { addManualResult, addTarget, updateTarget } from '../../data/repositories/targetRepo'
import { formatTargetValue, proposeTarget, type Proposal } from '../../data/targetViews'
import { addDays, diffDays } from '../../engine/dates'
import { DEFAULT_TARGET_WEEKS, MAX_TARGET_WEEKS, MIN_TARGET_WEEKS, eligibleExercise } from '../../reference/targets/eligible'
import { formatMinSecInput, parseDecimal, parseDuration } from '../../lib/numbers'
import { getRecordTest } from '../../types/records'
import type { PerformanceTarget, TargetSubject } from '../../types/target'

function unitOf(subject: TargetSubject): 'kg' | 's' | 'cm' {
  return subject.kind === 'exercise' ? 'kg' : getRecordTest(subject.test).unit
}

function valueLabel(subject: TargetSubject): string {
  if (subject.kind === 'exercise') return eligibleExercise(subject.exerciseId)?.bodyweightLoad ? 'Lest visé (kg, 1 répétition)' : 'Charge visée (kg, 1 répétition)'
  const unit = unitOf(subject)
  if (unit === 'cm') return 'Distance visée (cm)'
  return subject.test === 'bronco' ? 'Temps visé (min:s)' : 'Temps visé (s)'
}

/** Valeur saisie → valeur stockée (1RM total pour traction et dips, secondes, cm). null si illisible. */
function parseValue(subject: TargetSubject, raw: string, bodyweightKg: number): number | null {
  if (unitOf(subject) === 's') return parseDuration(raw)
  const n = parseDecimal(raw)
  if (n === null) return null
  return subject.kind === 'exercise' && eligibleExercise(subject.exerciseId)?.bodyweightLoad ? n + bodyweightKg : n
}

function weeksText(dueDate: string, today: string): string {
  const weeks = Math.round(diffDays(today, dueDate) / 7)
  return `${weeks} semaine${weeks > 1 ? 's' : ''}`
}

/** Proposition pour un exercice choisi : l'accepter, ou saisir sa propre valeur et son échéance. */
export function ProposalCard({ subject: initialSubject, onDone }: { subject: TargetSubject; onDone: () => void }) {
  const today = todayLocal()
  // Sujet figé au montage : le parent recrée l'objet à chaque rendu, la proposition ne doit être calculée qu'une fois.
  const [subject] = useState(initialSubject)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [own, setOwn] = useState(false)
  useEffect(() => {
    let alive = true
    void proposeTarget(subject, today).then((p) => {
      if (alive) setProposal(p)
    })
    return () => {
      alive = false
    }
  }, [subject, today])
  if (!proposal) return <p className="muted">Calcul de la proposition…</p>
  const s = proposal.suggestion

  async function accept() {
    if (s.kind !== 'proposition') return
    await addTarget({ subject, targetValue: s.targetValue, unit: unitOf(subject), startValue: proposal!.best?.value ?? null, dueDate: s.dueDate, origin: 'propose' }, today)
    onDone()
  }

  return (
    <section className="card target-proposal" aria-label={`Objectif : ${proposal.label}`}>
      <p className="card__title">{proposal.label}</p>
      {proposal.best ? <p className="meta">Niveau actuel : {formatTargetValue(subject, proposal.best.value, proposal.bodyweightKg)}</p> : null}
      {s.kind === 'proposition' ? (
        <>
          <p>
            Proposé : <strong>{formatTargetValue(subject, s.targetValue, proposal.bodyweightKg)}</strong> en {weeksText(s.dueDate, today)}
          </p>
          <p className="reason">Pourquoi : {s.reason}</p>
        </>
      ) : (
        <p className="reason">{s.reason}</p>
      )}
      {own ? (
        <TargetForm subject={subject} bodyweightKg={proposal.bodyweightKg} startValue={proposal.best?.value ?? null} onDone={onDone} />
      ) : (
        <div className="form-actions">
          {s.kind === 'proposition' ? (
            <button type="button" className="btn" onClick={() => void accept()}>
              Accepter
            </button>
          ) : null}
          <button type="button" className="btn btn--ghost" onClick={() => setOwn(true)}>
            Choisir ma valeur
          </button>
        </div>
      )}
    </section>
  )
}

/** Saisie ou modification de la valeur visée et de l'échéance. */
export function TargetForm({
  subject,
  bodyweightKg,
  startValue,
  existing,
  onDone,
}: {
  subject: TargetSubject
  bodyweightKg: number
  startValue: number | null
  existing?: PerformanceTarget
  onDone: () => void
}) {
  const today = todayLocal()
  const bodyweightLoad = subject.kind === 'exercise' && eligibleExercise(subject.exerciseId)?.bodyweightLoad === true
  const initialValue = existing ? (bodyweightLoad ? existing.targetValue - bodyweightKg : existing.targetValue) : null
  const isBronco = subject.kind === 'test' && subject.test === 'bronco'
  const [value, setValue] = useState(
    initialValue === null
      ? ''
      : isBronco
        ? `${Math.floor(initialValue / 60)}:${String(Math.round(initialValue % 60)).padStart(2, '0')}`
        : String(Math.round(initialValue * 100) / 100).replace('.', ','),
  )
  const [due, setDue] = useState(existing?.dueDate ?? addDays(today, DEFAULT_TARGET_WEEKS * 7))
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const parsed = parseValue(subject, value, bodyweightKg)
    if (parsed === null || !(parsed > 0)) return setError('Valeur illisible.')
    const weeks = diffDays(today, due) / 7
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || weeks < MIN_TARGET_WEEKS || weeks > MAX_TARGET_WEEKS) {
      return setError(`Choisis une échéance entre ${MIN_TARGET_WEEKS} et ${MAX_TARGET_WEEKS} semaines.`)
    }
    try {
      if (existing) await updateTarget(existing.id, { targetValue: parsed, dueDate: due, origin: 'joueur' })
      else await addTarget({ subject, targetValue: parsed, unit: unitOf(subject), startValue, dueDate: due, origin: 'joueur' }, today)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    }
  }

  const id = subject.kind === 'exercise' ? subject.exerciseId : subject.test
  return (
    <form className="target-form" onSubmit={(e) => void submit(e)} aria-label="Valeur visée">
      <div className="field-row">
        <div className="field">
          <label htmlFor={`target-value-${id}`}>{valueLabel(subject)}</label>
          {isBronco ? (
            <input id={`target-value-${id}`} type="text" inputMode="numeric" autoComplete="off" placeholder="4:50" value={value} onChange={(e) => setValue(formatMinSecInput(e.target.value))} />
          ) : (
            <input id={`target-value-${id}`} type="text" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
          )}
        </div>
        <div className="field">
          <label htmlFor={`target-due-${id}`}>Échéance</label>
          <input id={`target-due-${id}`} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : null}
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onDone}>
          Annuler
        </button>
        <button type="submit" className="btn">
          Enregistrer l’objectif
        </button>
      </div>
    </form>
  )
}

/** Résultat fait hors séance (charge × répétitions) pour un objectif sur un exercice. */
export function ManualResultForm({ target, onDone }: { target: PerformanceTarget; onDone: () => void }) {
  const today = todayLocal()
  const bodyweightLoad = target.subject.kind === 'exercise' && eligibleExercise(target.subject.exerciseId)?.bodyweightLoad === true
  const [load, setLoad] = useState('')
  const [reps, setReps] = useState('1')
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const loadKg = parseDecimal(load)
    const n = /^\d+$/.test(reps.trim()) ? Number(reps) : null
    if (loadKg === null || !(loadKg > 0) || n === null || n < 1) return setError('Indique une charge et un nombre de répétitions.')
    if (n > 10) return setError('Au-delà de 10 répétitions, l’estimation n’est pas fiable : fais une série plus lourde.')
    try {
      await addManualResult(target.id, { date: today, loadKg, reps: n })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    }
  }
  return (
    <form className="target-form" onSubmit={(e) => void submit(e)} aria-label="Ajouter un résultat">
      <div className="field-row">
        <div className="field">
          <label htmlFor={`manual-load-${target.id}`}>{bodyweightLoad ? 'Lest (kg)' : 'Charge (kg)'}</label>
          <input id={`manual-load-${target.id}`} type="text" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`manual-reps-${target.id}`}>Répétitions</label>
          <input id={`manual-reps-${target.id}`} type="text" inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} />
        </div>
      </div>
      {error ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : null}
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onDone}>
          Annuler
        </button>
        <button type="submit" className="btn">
          Enregistrer le résultat
        </button>
      </div>
    </form>
  )
}
