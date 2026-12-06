import { db } from '../db'
import { newSyncFields, nowIso, todayLocal } from '../ids'
import { HYROX_DIVISIONS, RACE_KINDS, type RaceObjective, type RaceObjectiveInput } from '../../types/objective'
import { activeRows, softDelete } from './base'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
/** Temps visé le plus long accepté : 48 h (trails très longs). */
const MAX_TARGET_SEC = 48 * 3600

/** Vérifie une épreuve ; `today` sert à refuser une date passée (ajout, ou date modifiée). */
function assertObjective(input: RaceObjectiveInput, today: string, checkPast: boolean): void {
  if (!RACE_KINDS.some((k) => k.value === input.kind)) throw new Error('Choisis le type d’épreuve.')
  if (!DATE_RE.test(input.date)) throw new Error('Date d’épreuve invalide (format AAAA-MM-JJ attendu).')
  if (checkPast && input.date < today) throw new Error('La date de l’épreuve est déjà passée.')
  if (input.targetTimeSec !== null && (!Number.isFinite(input.targetTimeSec) || input.targetTimeSec <= 0 || input.targetTimeSec > MAX_TARGET_SEC)) {
    throw new Error('Temps visé invalide.')
  }
  if (input.kind === 'trail') {
    if (input.distanceKm === null || !Number.isFinite(input.distanceKm) || input.distanceKm <= 0) {
      throw new Error('Indique la distance du trail en km.')
    }
    if (input.elevationM !== null && (!Number.isFinite(input.elevationM) || input.elevationM < 0)) {
      throw new Error('Dénivelé positif invalide.')
    }
  } else if (input.distanceKm !== null || input.elevationM !== null) {
    throw new Error('Distance et dénivelé ne se saisissent que pour un trail.')
  }
  if (input.hyroxDivision !== null) {
    if (input.kind !== 'hyrox') throw new Error('La catégorie ne se choisit que pour un Hyrox.')
    if (!HYROX_DIVISIONS.some((d) => d.value === input.hyroxDivision)) throw new Error('Catégorie Hyrox inconnue.')
  }
}

/** Épreuves actives triées par date. `from` (AAAA-MM-JJ) exclut les épreuves antérieures. */
export async function listObjectives(from?: string): Promise<RaceObjective[]> {
  const rows = await activeRows(db.objectives)
  return rows.filter((o) => from === undefined || o.date >= from).sort((a, b) => a.date.localeCompare(b.date))
}

export async function addObjective(input: RaceObjectiveInput, today: string = todayLocal()): Promise<RaceObjective> {
  const clean = { ...input, name: input.name?.trim() || null }
  assertObjective(clean, today, true)
  const created: RaceObjective = { ...newSyncFields(), ...clean, createdOn: today }
  await db.objectives.add(created)
  return created
}

/** Modifie une épreuve ; une date ne peut être déplacée dans le passé (une épreuve passée garde la sienne). */
export async function updateObjective(id: string, changes: Partial<RaceObjectiveInput>, today: string = todayLocal()): Promise<RaceObjective> {
  return db.transaction('rw', db.objectives, async () => {
    const existing = await db.objectives.get(id)
    if (!existing || existing.deletedAt !== null) throw new Error('Épreuve introuvable.')
    const next: RaceObjective = { ...existing, ...changes, createdOn: existing.createdOn, updatedAt: nowIso() }
    if (changes.name !== undefined) next.name = changes.name?.trim() || null
    assertObjective(next, today, next.date !== existing.date)
    await db.objectives.put(next)
    return next
  })
}

export async function removeObjective(id: string): Promise<void> {
  await softDelete(db.objectives, id)
}
