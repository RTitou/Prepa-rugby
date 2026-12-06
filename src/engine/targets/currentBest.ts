import { CURRENT_BEST_WINDOW_DAYS, EXERCISE_RECORD_TEST, TARGET_MAX_REPS, eligibleExercise } from '../../reference/targets/eligible'
import { getRecordTest, recordExerciseId, type PerformanceRecord } from '../../types/records'
import type { LoggedSet } from '../../types/plan'
import type { ManualResult, TargetSubject } from '../../types/target'
import { addDays } from '../dates'
import { estimateOneRepMax } from '../progression/oneRepMax'

/*
 * Niveau actuel d'un joueur sur un exercice ou un test (veille objectifs parallèles § 5.1) : meilleur résultat des 120 derniers
 * jours parmi les records, les séries saisies en séance et les résultats ajoutés à la main. Fonctions pures.
 */

export interface Best {
  /** 1RM estimé en kg (charge totale pour traction et dips), ou temps (s) / distance (cm) pour un test. */
  value: number
  date: string
}

/** Séries terminées d'un journal de séance, avec leur date. */
export interface DatedSets {
  date: string
  sets: readonly LoggedSet[]
}

export interface BestInput {
  subject: TargetSubject
  records: readonly PerformanceRecord[]
  /** Journaux de séance terminés. */
  logs: readonly DatedSets[]
  manualResults: readonly ManualResult[]
  /** Poids de corps (kg), pour traction et dips lestés. */
  bodyweightKg: number
  today: string
}

/** Vrai quand plus bas vaut mieux (temps). */
export function lowerIsBetter(subject: TargetSubject): boolean {
  return subject.kind === 'test' && getRecordTest(subject.test).kind === 'time'
}

/** 1RM estimé d'une série (charge × répétitions), null si la série n'est pas exploitable (plus de 10 répétitions). */
function setOneRepMax(loadKg: number | null, reps: number | null, extraKg: number): number | null {
  if (loadKg === null || reps === null || reps < 1 || reps > TARGET_MAX_REPS) return null
  const load = loadKg + extraKg
  return load > 0 ? estimateOneRepMax(load, reps) : null
}

export function currentBest(input: BestInput): Best | null {
  const from = addDays(input.today, -CURRENT_BEST_WINDOW_DAYS)
  const inWindow = (date: string) => date >= from && date <= input.today
  const candidates: Best[] = []
  const { subject } = input

  if (subject.kind === 'test') {
    for (const r of input.records) {
      if (r.deletedAt === null && r.test === subject.test && inWindow(r.date)) candidates.push({ value: r.value, date: r.date })
    }
    const lower = lowerIsBetter(subject)
    return candidates.reduce<Best | null>((best, c) => (best === null || (lower ? c.value < best.value : c.value > best.value) ? c : best), null)
  }

  const eligible = eligibleExercise(subject.exerciseId)
  const extra = eligible?.bodyweightLoad ? input.bodyweightKg : 0
  const test = EXERCISE_RECORD_TEST[subject.exerciseId]
  for (const r of input.records) {
    if (r.deletedAt !== null || !test || r.test !== test || !inWindow(r.date)) continue
    if (recordExerciseId(r) !== subject.exerciseId) continue
    const value = setOneRepMax(r.value, r.reps, 0)
    if (value !== null) candidates.push({ value, date: r.date })
  }
  for (const log of input.logs) {
    if (!inWindow(log.date)) continue
    for (const s of log.sets) {
      if (s.exerciseId !== subject.exerciseId) continue
      const value = setOneRepMax(s.loadKg, s.reps, extra)
      if (value !== null) candidates.push({ value, date: log.date })
    }
  }
  for (const m of input.manualResults) {
    if (!inWindow(m.date)) continue
    const value = setOneRepMax(m.loadKg, m.reps, extra)
    if (value !== null) candidates.push({ value, date: m.date })
  }
  return candidates.reduce<Best | null>((best, c) => (best === null || c.value > best.value ? c : best), null)
}
