import { getExercise } from '../../reference/exercises/library'
import {
  BEGINNER_TEST_FACTOR,
  DEFAULT_TARGET_WEEKS,
  EXERCISE_RECORD_TEST,
  OFFSEASON_GAIN_FACTOR,
  STRENGTH_GAIN_12_WEEKS,
  TARGET_SOURCE_IDS,
  TEST_MARGIN_12_WEEKS,
  eligibleExercise,
} from '../../reference/targets/eligible'
import { PLAY_LEVELS, type LiftingExperience, type Line, type PlayLevel, type Sex } from '../../types/profile'
import type { BodyZone } from '../../types/reference'
import type { PerformanceRecord, RecordTest } from '../../types/records'
import type { TargetSubject } from '../../types/target'
import { addDays } from '../dates'
import { compareRecord } from '../weaknesses/compare'
import type { Best } from './currentBest'
import { lowerIsBetter } from './currentBest'

/*
 * Objectif proposé (veille objectifs parallèles § 5) : meilleur niveau actuel + gain réaliste sur 12 semaines selon l'ancienneté,
 * plafonné par le repère du niveau du dessus quand il existe (s'il est déjà dépassé, le taux seul s'applique). Rien sans donnée,
 * rien sur une zone blessée. Fonction pure.
 */

/** Zones sollicitées par un test sans exercice de bibliothèque (Bronco, T-test) : jambes. */
const RUNNING_ZONES: BodyZone[] = ['ischios', 'quadriceps-adducteurs-aine', 'genou', 'cheville-pied', 'mollet-achille']

const TEST_EXERCISE: Partial<Record<RecordTest, string>> = { 'sprint-10m': 'sprint-10m', 'broad-jump': 'broad-jump' }

/** Zones qu'un exercice ou un test sollicite (pour la pause et l'absence de proposition en cas de blessure). */
export function subjectZones(subject: TargetSubject): BodyZone[] {
  const id = subject.kind === 'exercise' ? subject.exerciseId : TEST_EXERCISE[subject.test]
  return id ? (getExercise(id)?.zones ?? []) : RUNNING_ZONES
}

export function subjectInjured(subject: TargetSubject, injuryZones: readonly BodyZone[]): boolean {
  return subjectZones(subject).some((z) => injuryZones.includes(z))
}

export interface SuggestInput {
  subject: TargetSubject
  best: Best | null
  experience: LiftingExperience
  offseason: boolean
  player: { sex: Sex; line: Line; level: PlayLevel }
  bodyweightKg: number
  injuryZones: readonly BodyZone[]
  today: string
}

export type Suggestion =
  | { kind: 'proposition'; targetValue: number; dueDate: string; reason: string; sourceIds: string[] }
  | { kind: 'aucune'; reason: string }

const EXPERIENCE_TEXT: Record<LiftingExperience, string> = {
  'moins-6-mois': 'moins de 6 mois de musculation',
  '6-24-mois': '6 à 24 mois de musculation',
  'plus-24-mois': 'plus de 24 mois de musculation',
}

const pct = (x: number) => `${(Math.abs(x) * 100).toFixed(1).replace('.0', '').replace('.', ',')} %`
const levelLabel = (level: PlayLevel) => PLAY_LEVELS.find((l) => l.value === level)?.label ?? level

/** Plafond « niveau du dessus » dans l'unité de l'objectif, ou null sans repère comparable. */
function normCap(input: SuggestInput, best: Best): { cap: number; level: PlayLevel } | null {
  const { subject } = input
  const test = subject.kind === 'test' ? subject.test : EXERCISE_RECORD_TEST[subject.exerciseId]
  if (!test) return null
  const record: PerformanceRecord = {
    id: 'objectif',
    updatedAt: input.today,
    deletedAt: null,
    test,
    value: best.value,
    unit: subject.kind === 'exercise' ? 'kg' : lowerIsBetter(subject) ? 's' : 'cm',
    reps: subject.kind === 'exercise' ? 1 : null,
    date: best.date,
    ...(subject.kind === 'exercise' && test === 'squat' ? { variant: subject.exerciseId === 'front-squat' ? ('front-squat' as const) : ('back-squat' as const) } : {}),
  }
  const c = compareRecord(input.player, record, input.bodyweightKg)
  if (!c.available || !(c.value > 0)) return null
  // La valeur du repère est proportionnelle au 1RM (ou au temps) du joueur : le plafond se ramène à l'unité de l'objectif.
  return { cap: (best.value * c.norm.mean) / c.value, level: c.targetLevel }
}

export function suggestTarget(input: SuggestInput): Suggestion {
  const { subject, best } = input
  if (subjectInjured(subject, input.injuryZones)) {
    return { kind: 'aucune', reason: 'Blessure active sur cette zone : pas de nouvel objectif pour l’instant, voir un médecin ou un kiné.' }
  }
  if (!best) {
    return {
      kind: 'aucune',
      reason:
        subject.kind === 'exercise'
          ? 'Fais une première séance avec cet exercice ou ajoute un résultat pour qu’on te propose un objectif.'
          : 'Ajoute un résultat de ce test dans tes records pour qu’on te propose un objectif.',
    }
  }
  const dueDate = addDays(input.today, DEFAULT_TARGET_WEEKS * 7)
  let rate: number
  if (subject.kind === 'exercise') {
    const family = eligibleExercise(subject.exerciseId)?.family ?? 'poly-haut'
    rate = STRENGTH_GAIN_12_WEEKS[family][input.experience] * (input.offseason ? OFFSEASON_GAIN_FACTOR : 1)
  } else {
    rate = (TEST_MARGIN_12_WEEKS[subject.test] ?? 0) * (input.experience === 'moins-6-mois' ? BEGINNER_TEST_FACTOR : 1)
  }
  let target = best.value * (1 + rate)
  let capText = ''
  const cap = normCap(input, best)
  const lower = lowerIsBetter(subject)
  if (cap) {
    const beyond = lower ? cap.cap < best.value : cap.cap > best.value
    const tooFar = lower ? target < cap.cap : target > cap.cap
    if (beyond && tooFar) {
      target = cap.cap
      capText = ` Plafonné au repère ${levelLabel(cap.level)}.`
    }
  }
  // Arrondi utile : 2,5 kg pour une charge, 0,01 s pour un temps, 1 cm pour une distance.
  const rounded =
    subject.kind === 'exercise' ? Math.round(target / 2.5) * 2.5 : lower ? Math.floor(target * 100) / 100 : Math.ceil(target)
  const context = subject.kind === 'exercise' ? `${EXPERIENCE_TEXT[input.experience]}${input.offseason ? ', intersaison' : ', en saison'}` : input.experience === 'moins-6-mois' ? 'débutant' : 'marge réaliste'
  return {
    kind: 'proposition',
    targetValue: rounded,
    dueDate,
    reason: `${lower ? '−' : '+'}${pct(rate)} en ${DEFAULT_TARGET_WEEKS} semaines (${context}).${capText}`,
    sourceIds: [...TARGET_SOURCE_IDS, ...(subject.kind === 'test' ? ['murphy-2023'] : [])],
  }
}
