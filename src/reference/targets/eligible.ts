import type { LiftingExperience } from '../../types/profile'
import type { RecordTest } from '../../types/records'

/*
 * Objectifs chiffrés : exercices et tests proposés au joueur, et taux de progression réalistes (veille objectifs parallèles § 5
 * et table § 6). Les taux sont des choix prudents de pratique de terrain (niveau C) : aucune méta-analyse ne donne un gain en %
 * par semaine selon l'ancienneté. La fixation d'objectifs précis, difficiles et acceptés suit Locke & Latham 2002 ; l'objectif
 * de processus affiché à côté suit Williamson 2022 (niveau A).
 */

/** Famille de progression d'un exercice chargé. */
export type StrengthFamily = 'poly-bas' | 'poly-haut' | 'lourd-guide'

/** Groupe affiché dans le choix des exercices. */
export type TargetGroup = 'bas' | 'haut' | 'vitesse'

export const TARGET_GROUP_LABELS: Record<TargetGroup, string> = {
  bas: 'Bas du corps',
  haut: 'Haut du corps',
  vitesse: 'Vitesse et explosivité',
}

export interface EligibleExercise {
  exerciseId: string
  group: Exclude<TargetGroup, 'vitesse'> | 'vitesse'
  family: StrengthFamily
  /** Traction et dips : le 1RM se calcule sur poids de corps + lest ; l'objectif s'affiche en lest. */
  bodyweightLoad?: true
}

export const ELIGIBLE_EXERCISES: readonly EligibleExercise[] = [
  { exerciseId: 'back-squat', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'front-squat', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'safety-bar-squat', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'deadlift', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'trap-bar-deadlift', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'romanian-deadlift', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'hip-thrust', group: 'bas', family: 'lourd-guide' },
  { exerciseId: 'bulgarian-split-squat', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'back-rack-lunge', group: 'bas', family: 'poly-bas' },
  { exerciseId: 'leg-press', group: 'bas', family: 'lourd-guide' },
  { exerciseId: 'bench-press', group: 'haut', family: 'poly-haut' },
  { exerciseId: 'dumbbell-bench-press', group: 'haut', family: 'poly-haut' },
  { exerciseId: 'overhead-press', group: 'haut', family: 'poly-haut' },
  { exerciseId: 'pull-up-weighted', group: 'haut', family: 'poly-haut', bodyweightLoad: true },
  { exerciseId: 'bent-over-row', group: 'haut', family: 'poly-haut' },
  { exerciseId: 'dips', group: 'haut', family: 'poly-haut', bodyweightLoad: true },
  { exerciseId: 'power-clean', group: 'vitesse', family: 'poly-haut' },
]

/** Tests de Records en temps ou en distance (les sauts latéraux n'ont pas de marge sourcée : non proposés). */
export const ELIGIBLE_TESTS: readonly RecordTest[] = ['sprint-10m', 'sprint-40m', 'bronco', 't-test', 'broad-jump']

/** Test de Records qui mesure aussi un exercice (même mouvement) : ses records comptent pour l'objectif. */
export const EXERCISE_RECORD_TEST: Partial<Record<string, RecordTest>> = {
  'back-squat': 'squat',
  'front-squat': 'squat',
  'bench-press': 'developpe-couche',
  deadlift: 'souleve-de-terre',
}

/** Gain de 1RM proposé sur 12 semaines en saison, par famille et ancienneté (table § 6 ; niveau C). */
export const STRENGTH_GAIN_12_WEEKS: Record<StrengthFamily, Record<LiftingExperience, number>> = {
  'poly-bas': { 'moins-6-mois': 0.15, '6-24-mois': 0.075, 'plus-24-mois': 0.03 },
  'poly-haut': { 'moins-6-mois': 0.1, '6-24-mois': 0.05, 'plus-24-mois': 0.02 },
  'lourd-guide': { 'moins-6-mois': 0.2, '6-24-mois': 0.1, 'plus-24-mois': 0.04 },
}

/** Intersaison : gains de force ×1,25 (niveau C). */
export const OFFSEASON_GAIN_FACTOR = 1.25

/** Marge proposée sur 12 semaines pour les tests (négatif = temps plus court) ; débutant ×1,5 (table § 6 ; niveau C). */
export const TEST_MARGIN_12_WEEKS: Partial<Record<RecordTest, number>> = {
  'sprint-10m': -0.02,
  'sprint-40m': -0.015,
  'broad-jump': 0.04,
  bronco: -0.03,
  't-test': -0.03,
}
export const BEGINNER_TEST_FACTOR = 1.5

/** Durée d'un objectif : 12 semaines par défaut, de 4 à 26. */
export const DEFAULT_TARGET_WEEKS = 12
export const MIN_TARGET_WEEKS = 4
export const MAX_TARGET_WEEKS = 26

/** Fenêtre du « niveau actuel » : meilleur résultat des 120 derniers jours. */
export const CURRENT_BEST_WINDOW_DAYS = 120

/** Un objectif de force ne se valide que sur une série de 10 répétitions ou moins (Epley peu fiable au-delà). */
export const TARGET_MAX_REPS = 10

export const TARGET_SOURCE_IDS = ['veille-objectifs-paralleles', 'locke-latham-2002', 'williamson-2022', 'mcmaster-2013']

export function eligibleExercise(exerciseId: string): EligibleExercise | undefined {
  return ELIGIBLE_EXERCISES.find((e) => e.exerciseId === exerciseId)
}
