import { db } from '../db'
import { newSyncFields, nowIso, todayLocal } from '../ids'
import { getExercise } from '../../reference/exercises/library'
import { ALL_RECORD_TESTS } from '../../types/records'
import type { ExerciseCategory } from '../../types/reference'
import { subjectKey, type ManualResult, type PerformanceTarget, type PerformanceTargetInput, type TargetSubject } from '../../types/target'
import { activeRows, softDelete } from './base'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Familles d'exercices qui acceptent un objectif chiffré (charges, 1RM estimé). La liste précise des exercices proposés au
 * joueur est dans le référentiel des objectifs (phase 7) ; ici, on refuse seulement ce qui n'a pas de sens.
 */
const LOADED_CATEGORIES: readonly ExerciseCategory[] = ['force-bas', 'force-haut', 'puissance']

function assertSubject(subject: TargetSubject, unit: PerformanceTargetInput['unit']): void {
  if (subject.kind === 'exercise') {
    const exercise = getExercise(subject.exerciseId)
    if (!exercise || !LOADED_CATEGORIES.includes(exercise.category)) {
      throw new Error('Cet exercice ne permet pas de fixer un objectif chiffré.')
    }
    if (unit !== 'kg') throw new Error('Un objectif sur un exercice se fixe en kg.')
    return
  }
  const def = ALL_RECORD_TESTS.find((t) => t.test === subject.test)
  if (!def || def.kind === 'weight') throw new Error('Ce test ne permet pas de fixer un objectif chiffré.')
  if (unit !== def.unit) throw new Error(`Un objectif sur ce test se fixe en ${def.unit}.`)
}

function assertManualResult(r: ManualResult): void {
  if (!DATE_RE.test(r.date)) throw new Error('Date du résultat invalide.')
  if (!Number.isFinite(r.loadKg) || r.loadKg <= 0) throw new Error('Charge invalide.')
  if (!Number.isInteger(r.reps) || r.reps < 1) throw new Error('Nombre de répétitions invalide.')
}

function assertTarget(input: PerformanceTargetInput): void {
  assertSubject(input.subject, input.unit)
  if (!Number.isFinite(input.targetValue) || input.targetValue <= 0) throw new Error('Valeur visée invalide.')
  if (input.startValue !== null && (!Number.isFinite(input.startValue) || input.startValue <= 0)) throw new Error('Valeur de départ invalide.')
  if (!DATE_RE.test(input.startDate) || !DATE_RE.test(input.dueDate)) throw new Error('Date invalide (format AAAA-MM-JJ attendu).')
  if (input.dueDate <= input.startDate) throw new Error('L’échéance doit tomber après le début de l’objectif.')
  if (input.origin !== 'propose' && input.origin !== 'joueur') throw new Error('Origine de l’objectif inconnue.')
  if (input.subject.kind === 'test' && input.manualResults.length > 0) {
    throw new Error('Pour un test, ajoute ton résultat dans Records.')
  }
  input.manualResults.forEach(assertManualResult)
}

/** En cours : ni supprimé, ni atteint. */
const isActive = (t: PerformanceTarget) => t.deletedAt === null && t.achievedAt === null

/** Objectifs (en cours et atteints, hors supprimés), triés par échéance. */
export async function listTargets(): Promise<PerformanceTarget[]> {
  const rows = await activeRows(db.targets)
  return rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

/** Objectifs en cours seulement. */
export async function listActiveTargets(): Promise<PerformanceTarget[]> {
  return (await listTargets()).filter(isActive)
}

/** Ajoute un objectif ; un seul objectif en cours par exercice ou par test. `startDate` vaut aujourd'hui par défaut. */
export async function addTarget(
  input: Omit<PerformanceTargetInput, 'startDate' | 'achievedAt' | 'manualResults'> & Partial<Pick<PerformanceTargetInput, 'startDate'>>,
  today: string = todayLocal(),
): Promise<PerformanceTarget> {
  const full: PerformanceTargetInput = { ...input, startDate: input.startDate ?? today, achievedAt: null, manualResults: [] }
  assertTarget(full)
  return db.transaction('rw', db.targets, async () => {
    const key = subjectKey(full.subject)
    if ((await listActiveTargets()).some((t) => subjectKey(t.subject) === key)) {
      throw new Error('Tu as déjà un objectif en cours sur cet exercice : modifie-le plutôt.')
    }
    const created: PerformanceTarget = { ...newSyncFields(), ...full }
    await db.targets.add(created)
    return created
  })
}

/** Modifie la valeur visée, l'échéance ou l'origine d'un objectif (le sujet ne change pas : en créer un autre). */
export async function updateTarget(
  id: string,
  changes: Partial<Pick<PerformanceTargetInput, 'targetValue' | 'dueDate' | 'origin'>>,
): Promise<PerformanceTarget> {
  return db.transaction('rw', db.targets, async () => {
    const existing = await db.targets.get(id)
    if (!existing || existing.deletedAt !== null) throw new Error('Objectif introuvable.')
    const next: PerformanceTarget = { ...existing, ...changes, updatedAt: nowIso() }
    assertTarget(next)
    await db.targets.put(next)
    return next
  })
}

/** Ajoute un résultat fait hors séance (charge × répétitions) à un objectif sur un exercice. */
export async function addManualResult(id: string, result: ManualResult): Promise<PerformanceTarget> {
  assertManualResult(result)
  return db.transaction('rw', db.targets, async () => {
    const existing = await db.targets.get(id)
    if (!existing || existing.deletedAt !== null) throw new Error('Objectif introuvable.')
    if (existing.subject.kind !== 'exercise') throw new Error('Pour un test, ajoute ton résultat dans Records.')
    const next: PerformanceTarget = { ...existing, manualResults: [...existing.manualResults, result], updatedAt: nowIso() }
    await db.targets.put(next)
    return next
  })
}

/** Marque l'objectif atteint (une seule fois : un objectif déjà atteint garde sa date). */
export async function markAchieved(id: string, at: string = nowIso()): Promise<PerformanceTarget> {
  return db.transaction('rw', db.targets, async () => {
    const existing = await db.targets.get(id)
    if (!existing || existing.deletedAt !== null) throw new Error('Objectif introuvable.')
    if (existing.achievedAt !== null) return existing
    const next: PerformanceTarget = { ...existing, achievedAt: at, updatedAt: nowIso() }
    await db.targets.put(next)
    return next
  })
}

export async function removeTarget(id: string): Promise<void> {
  await softDelete(db.targets, id)
}
