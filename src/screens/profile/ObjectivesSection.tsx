import { useState, type FormEvent } from 'react'
import { useMatches, useObjectives } from '../../data/hooks'
import { todayLocal } from '../../data/ids'
import { addObjective, removeObjective, updateObjective } from '../../data/repositories/objectiveRepo'
import { diffDays, mondayOf } from '../../engine/dates'
import { hoursBetween } from '../../engine/matchDay'
import { formatRaceTime } from '../../engine/objectives/pace'
import { phaseAt } from '../../engine/objectives/periodize'
import { LONG_RACES, RACE_MATCH_CONFLICT_HOURS, RACE_PHASE_LABELS, RACE_PLANS, raceCategory } from '../../reference/objectives/phases'
import { dateLong } from '../../lib/format'
import { parseDecimal } from '../../lib/numbers'
import type { Match } from '../../types/calendar'
import { HYROX_DIVISIONS, RACE_KINDS, raceKindLabel, type HyroxDivision, type RaceKind, type RaceObjective } from '../../types/objective'
import type { TrainingPhase } from '../../types/profile'
import RadioGroup from '../shared/RadioGroup'
import SettingsGroup from './SettingsGroup'

/** Temps visé saisi : « 1:45 » (h:mm) pour un semi, « 48:30 » (min:s) pour un 10 km, ou « 1:45:00 ». Renvoie des secondes. */
export function parseRaceTime(raw: string, kind: RaceKind): number | null {
  const text = raw.trim().replace(/\s/g, '').replace(/h/i, ':')
  if (text === '') return null
  const parts = text.split(':')
  if (parts.some((p) => !/^\d+$/.test(p)) || parts.length > 3) return Number.NaN
  const n = parts.map(Number)
  if (n.length === 3) return n[0]! * 3600 + n[1]! * 60 + n[2]!
  // Deux nombres : heures et minutes pour les épreuves longues, minutes et secondes pour un 10 km.
  if (n.length === 2) return kind === '10km' ? n[0]! * 60 + n[1]! : n[0]! * 3600 + n[1]! * 60
  return n[0]! * 60
}

/**
 * Saisie du temps visé avec le clavier numérique du téléphone, qui n'a pas de « : » : les deux-points sont ajoutés tout seuls.
 * 10 km : « 4830 » → « 48:30 », « 10230 » → « 1:02:30 ». Autres épreuves : « 145 » → « 1:45 », « 14500 » → « 1:45:00 »,
 * « 123000 » → « 12:30:00 ».
 */
export function formatRaceTimeInput(raw: string, kind: RaceKind | ''): string {
  const d = raw.replace(/\D/g, '').slice(0, kind === '10km' ? 5 : 6)
  if (kind === '10km') {
    if (d.length <= 2) return d
    if (d.length <= 4) return `${d.slice(0, 2)}:${d.slice(2)}`
    return `${d[0]}:${d.slice(1, 3)}:${d.slice(3)}`
  }
  if (d.length <= 1) return d
  if (d.length <= 3) return `${d[0]}:${d.slice(1)}`
  if (d.length <= 5) return `${d[0]}:${d.slice(1, 3)}:${d.slice(3)}`
  return `${d.slice(0, 2)}:${d.slice(2, 4)}:${d.slice(4)}`
}

/** Résumé de la section repliée : la prochaine épreuve et son compte à rebours. */
function objectivesSummary(list: RaceObjective[], today: string): string {
  const next = list.filter((o) => o.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  if (next.length === 0) return 'Aucune épreuve prévue'
  const o = next[0]!
  const days = diffDays(today, o.date)
  return `${o.name ?? raceKindLabel(o.kind)} · ${days === 0 ? 'aujourd’hui' : `J-${days}`}${next.length > 1 ? ` · +${next.length - 1}` : ''}`
}

function secondsToInput(sec: number | null): string {
  if (sec === null) return ''
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = Math.round(sec % 60)
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}${s ? `:${String(s).padStart(2, '0')}` : ''}` : `${m}:${String(s).padStart(2, '0')}`
}

function weeksUntil(date: string, today: string): number {
  return Math.round(diffDays(mondayOf(today), mondayOf(date)) / 7)
}

/** Phase de la préparation cette semaine, ou « pas encore commencée ». */
function phaseText(o: RaceObjective, today: string): string {
  const plan = RACE_PLANS[raceCategory(o.kind, o.distanceKm)]
  const phase = phaseAt(plan, weeksUntil(o.date, today))
  return phase ? RACE_PHASE_LABELS[phase] : `préparation dans ${weeksUntil(o.date, today) - plan.horizonWeeks + 1} sem.`
}

/** Avertissements d'une épreuve : préparation courte, épreuve longue en saison, match proche, chevauchement. */
export function objectiveWarnings(
  o: Pick<RaceObjective, 'kind' | 'date' | 'distanceKm'> & { id?: string },
  today: string,
  matches: readonly Match[],
  others: readonly RaceObjective[],
  phase: TrainingPhase | undefined,
): string[] {
  const out: string[] = []
  const category = raceCategory(o.kind, o.distanceKm)
  const plan = RACE_PLANS[category]
  const weeks = weeksUntil(o.date, today) + 1
  if (weeks < plan.minWeeks) {
    out.push(`Moins de ${plan.minWeeks} semaines de préparation (${weeks} restantes) : plan raccourci, vise de finir plutôt qu’un chrono.`)
  }
  if (LONG_RACES.includes(category) && phase?.kind !== 'intersaison') {
    out.push('Épreuve longue en pleine saison de rugby : course plafonnée (3 séances et 4 h par semaine) pour protéger ton rugby.')
  }
  for (const m of matches) {
    if (Math.abs(hoursBetween({ date: o.date, time: null }, { date: m.date, time: m.time })) < RACE_MATCH_CONFLICT_HOURS) {
      out.push(`Match le ${dateLong(m.date)}, à moins de ${RACE_MATCH_CONFLICT_HOURS} h de l’épreuve : la récupération sera courte.`)
    }
  }
  const overlap = others.filter((r) => r.id !== o.id && r.date !== o.date && Math.abs(diffDays(r.date, o.date)) < 7 * plan.horizonWeeks)
  if (overlap.length > 0) {
    out.push(`Préparations qui se chevauchent avec ${overlap.map((r) => r.name ?? raceKindLabel(r.kind)).join(', ')} : seule la plus proche est suivie chaque semaine.`)
  }
  return out
}

interface Draft {
  kind: RaceKind | ''
  date: string
  name: string
  time: string
  distance: string
  elevation: string
  division: HyroxDivision | ''
}

const EMPTY: Draft = { kind: '', date: '', name: '', time: '', distance: '', elevation: '', division: '' }

function draftOf(o: RaceObjective): Draft {
  return {
    kind: o.kind,
    date: o.date,
    name: o.name ?? '',
    time: secondsToInput(o.targetTimeSec),
    distance: o.distanceKm === null ? '' : String(o.distanceKm).replace('.', ','),
    elevation: o.elevationM === null ? '' : String(o.elevationM),
    division: o.hyroxDivision ?? '',
  }
}

function ObjectiveForm({
  initial,
  editingId,
  matches,
  others,
  phase,
  onDone,
}: {
  initial: Draft
  editingId: string | null
  matches: readonly Match[]
  others: readonly RaceObjective[]
  phase: TrainingPhase | undefined
  onDone: (message: string) => void
}) {
  const today = todayLocal()
  const [draft, setDraft] = useState<Draft>(initial)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch })
  const kind = draft.kind
  const distance = parseDecimal(draft.distance)
  const warnings =
    kind !== '' && /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && draft.date >= today
      ? objectiveWarnings({ kind, date: draft.date, distanceKm: kind === 'trail' ? distance : null, ...(editingId ? { id: editingId } : {}) }, today, matches, others, phase)
      : []

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (kind === '') return setError('Choisis le type d’épreuve.')
    if (draft.date === '') return setError('Indique la date de l’épreuve.')
    const time = parseRaceTime(draft.time, kind)
    if (time !== null && (Number.isNaN(time) || time <= 0)) return setError('Temps visé illisible : écris par exemple 1:45 ou 48:30.')
    if (kind === 'trail' && (distance === null || distance <= 0)) return setError('Indique la distance du trail en km.')
    const elevation = draft.elevation.trim() === '' ? null : parseDecimal(draft.elevation)
    if (kind === 'trail' && draft.elevation.trim() !== '' && elevation === null) return setError('Dénivelé positif illisible.')
    const input = {
      kind,
      date: draft.date,
      name: draft.name.trim() || null,
      targetTimeSec: time,
      distanceKm: kind === 'trail' ? distance : null,
      elevationM: kind === 'trail' ? elevation : null,
      hyroxDivision: kind === 'hyrox' && draft.division !== '' ? draft.division : null,
    }
    try {
      if (editingId) await updateObjective(editingId, input, today)
      else await addObjective(input, today)
      onDone(editingId ? 'Épreuve modifiée : tes semaines à venir sont adaptées.' : 'Épreuve ajoutée : tes semaines à venir sont adaptées.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    }
  }

  return (
    <form className="card objective-form" onSubmit={(e) => void submit(e)} aria-label={editingId ? 'Modifier l’épreuve' : 'Nouvelle épreuve'}>
      <RadioGroup<RaceKind>
        legend="Type d’épreuve"
        name="objective-kind"
        options={RACE_KINDS.map((k) => ({ value: k.value, label: k.label }))}
        value={draft.kind}
        onChange={(k) => set({ kind: k, time: formatRaceTimeInput(draft.time, k) })}
      />
      <div className="field">
        <label htmlFor="objective-date">Date</label>
        <input id="objective-date" type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="objective-name">Nom (facultatif)</label>
        <input id="objective-name" type="text" value={draft.name} onChange={(e) => set({ name: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="objective-time">Temps visé (facultatif)</label>
        <input
          id="objective-time"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={kind === '10km' ? '48:30' : '1:45'}
          value={draft.time}
          onChange={(e) => set({ time: formatRaceTimeInput(e.target.value, kind) })}
        />
        <small className="muted">
          {kind === '10km' ? 'Tape les chiffres, les « : » s’ajoutent seuls : 4830 donne 48:30.' : 'Tape les chiffres, les « : » s’ajoutent seuls : 145 donne 1 h 45.'} Sans temps
          visé, tes séances se font à l’effort ressenti.
        </small>
      </div>
      {kind === 'trail' ? (
        <div className="field-row">
          <div className="field">
            <label htmlFor="objective-distance">Distance (km)</label>
            <input id="objective-distance" type="text" inputMode="decimal" value={draft.distance} onChange={(e) => set({ distance: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="objective-elevation">D+ (m, facultatif)</label>
            <input id="objective-elevation" type="text" inputMode="numeric" value={draft.elevation} onChange={(e) => set({ elevation: e.target.value })} />
          </div>
        </div>
      ) : null}
      {kind === 'hyrox' ? (
        <div className="field">
          <label htmlFor="objective-division">Catégorie (facultatif)</label>
          <select id="objective-division" value={draft.division} onChange={(e) => set({ division: e.target.value as HyroxDivision | '' })}>
            <option value="">Non précisée</option>
            {HYROX_DIVISIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {warnings.map((w) => (
        <p key={w} className="banner banner--warn">
          {w}
        </p>
      ))}
      {error ? (
        <p role="alert" className="form-error">
          {error}
        </p>
      ) : null}
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={() => onDone('')}>
          Annuler
        </button>
        <button type="submit" className="btn">
          Enregistrer
        </button>
      </div>
    </form>
  )
}

/** Épreuves parallèles (10 km, semi, marathon, trail, Hyrox) : la préparation s'ajoute aux semaines, le rugby passe d'abord. */
export default function ObjectivesSection({ phase }: { phase: TrainingPhase | undefined }) {
  const today = todayLocal()
  const objectives = useObjectives(today)
  const matches = useMatches(today)
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const list = objectives ?? []

  return (
    <SettingsGroup id="h-epreuves" title="Épreuves parallèles" summary={objectivesSummary(list, today)}>
      <p className="muted">10 km, semi, marathon, trail ou Hyrox : tes semaines se préparent vers la date, autour du rugby.</p>
      <ul className="objective-list">
        {list.map((o) => {
          const days = diffDays(today, o.date)
          const warnings = objectiveWarnings(o, today, matches ?? [], list, phase)
          return (
            <li key={o.id} className="card objective-card">
              <p className="card__title">
                {o.name ?? raceKindLabel(o.kind)} · {dateLong(o.date)}
              </p>
              <p className="meta">
                {[
                  o.name ? raceKindLabel(o.kind) : null,
                  o.kind === 'trail' && o.distanceKm !== null ? `${String(o.distanceKm).replace('.', ',')} km${o.elevationM ? `, ${o.elevationM} m D+` : ''}` : null,
                  o.targetTimeSec !== null ? `Objectif ${formatRaceTime(o.targetTimeSec)}` : 'Sans temps visé',
                  days === 0 ? 'C’est aujourd’hui' : `J-${days}`,
                  phaseText(o, today),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {warnings.map((w) => (
                <p key={w} className="banner banner--warn">
                  {w}
                </p>
              ))}
              <div className="form-actions">
                <button type="button" className="btn btn--ghost btn--small" onClick={() => setEditing({ id: o.id, draft: draftOf(o) })}>
                  Modifier
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => {
                    void removeObjective(o.id)
                    setMessage('Épreuve supprimée.')
                  }}
                >
                  Supprimer
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {message ? (
        <p role="status" className="form-ok">
          {message}
        </p>
      ) : null}
      {editing ? (
        <ObjectiveForm
          key={editing.id ?? 'new'}
          initial={editing.draft}
          editingId={editing.id}
          matches={matches ?? []}
          others={list}
          phase={phase}
          onDone={(text) => {
            setEditing(null)
            setMessage(text || null)
          }}
        />
      ) : (
        <button type="button" className="btn" onClick={() => setEditing({ id: null, draft: EMPTY })}>
          + Ajouter une épreuve
        </button>
      )}
    </SettingsGroup>
  )
}
