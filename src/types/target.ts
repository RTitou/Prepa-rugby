import type { RecordTest, RecordUnit } from './records'
import type { SyncFields, WithoutSync } from './sync'

/**
 * Ce que vise un objectif chiffré : un exercice chargé de la bibliothèque (mesuré en 1RM estimé, kg), ou un test de Records
 * (temps, distance ou charge, dans l'unité du test).
 */
export type TargetSubject = { kind: 'exercise'; exerciseId: string } | { kind: 'test'; test: RecordTest }

/** Origine de la valeur visée : proposée par l'appli, ou choisie par le joueur. */
export type TargetOrigin = 'propose' | 'joueur'

/** Résultat ajouté à la main sur un exercice (charge × répétitions), en plus des séries saisies en séance. */
export interface ManualResult {
  /** AAAA-MM-JJ */
  date: string
  loadKg: number
  reps: number
}

/**
 * Objectif chiffré : une valeur à atteindre avant une date. Pour une charge, `targetValue` et `startValue` sont des 1RM estimés
 * (même calcul qu'`estimateOneRepMax`) ; pour un temps, des secondes (plus bas = mieux) ; pour une distance, des cm.
 * Un objectif atteint reste en base (historique) avec `achievedAt`.
 */
export interface PerformanceTarget extends SyncFields {
  subject: TargetSubject
  targetValue: number
  unit: RecordUnit
  /** Meilleur niveau au moment de fixer l'objectif ; null sans donnée. */
  startValue: number | null
  /** AAAA-MM-JJ */
  startDate: string
  /** Échéance, AAAA-MM-JJ. */
  dueDate: string
  origin: TargetOrigin
  /** Horodatage ISO du jour où l'objectif a été atteint ; null tant qu'il ne l'est pas. */
  achievedAt: string | null
  /** Exercices seulement : résultats ajoutés à la main. */
  manualResults: ManualResult[]
}

export type PerformanceTargetInput = WithoutSync<PerformanceTarget>

/** Clé stable d'un sujet, pour comparer deux objectifs (« exercise:back-squat », « test:sprint-10m »). */
export function subjectKey(subject: TargetSubject): string {
  return subject.kind === 'exercise' ? `exercise:${subject.exerciseId}` : `test:${subject.test}`
}
