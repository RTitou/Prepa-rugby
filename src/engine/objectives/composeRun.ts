import { getWarmup, totalDurationMin } from '../../reference/activate/warmup'
import { RACE_PHASE_LABELS, type RaceCategory } from '../../reference/objectives/phases'
import { RACE_PACE_BLOCKS, RACE_PACE_RPE, RUN_SESSIONS, type RunSessionType } from '../../reference/objectives/runSessions'
import { raceKindLabel, type RaceLite } from '../../types/objective'
import type { PlanReason, PrescribedExercise, Session, SessionSlot } from '../../types/plan'
import type { PlanContext } from '../context'
import { sessionId } from '../week-builder/composeSession'
import { formatPace, formatRaceTime, trainingPaces, type TrainingPaces } from './pace'
import type { PilotRace, PlannedRun } from './periodize'

/*
 * Séances de course et d'Hyrox d'une épreuve parallèle (veille objectifs parallèles § 2 et § 3), et l'épreuve elle-même.
 * Fonctions pures. Blessures, douleurs et suspension sont appliquées ensuite par buildWeek, comme pour toute séance.
 */

/** Ateliers Hyrox, dans l'ordre officiel (hyrox.com) ; l'enchaînement en prend deux, qui tournent d'une semaine à l'autre. */
const HYROX_STATIONS = [
  'skierg-intermittent',
  'sled-push-conditioning',
  'sled-pull',
  'burpee-broad-jump',
  'rower-intermittent',
  'farmer-carry',
  'sandbag-lunges',
  'wall-balls',
] as const

/** Durée estimée de l'épreuve sans temps visé, en minutes (pour la charge du jour ; pratique de terrain). */
const DEFAULT_RACE_MIN: Record<RaceCategory, number> = {
  '10km': 55,
  semi: 120,
  marathon: 270,
  'trail-court': 150,
  'trail-long': 360,
  hyrox: 90,
}

const SLOT_BY_TYPE: Record<RunSessionType, SessionSlot> = {
  footing: 'course-facile',
  'sortie-longue': 'course-longue',
  seuil: 'course-qualite',
  fractionne: 'course-qualite',
  allure: 'course-qualite',
  cotes: 'course-qualite',
  'hyrox-enchainement': 'hyrox',
}

export function raceName(race: RaceLite): string {
  return race.name ?? raceKindLabel(race.kind)
}

function reason(code: string, text: string): PlanReason {
  return { code, text, source: 'objectif' }
}

function contextReasons(date: string, context: PlanContext | undefined): PlanReason[] {
  return [...(context?.reasons ?? []), ...(context?.dayReasons?.[date] ?? [])]
}

function capRpe(rpe: number, context: PlanContext | undefined): number {
  return Math.min(rpe, context?.maxTargetRpe ?? Infinity)
}

/** Repère d'allure affiché sous la séance, ou le RPE quand il n'y a pas de temps visé. */
function paceNote(type: RunSessionType, paces: TrainingPaces | null, rpe: [number, number]): string {
  if (!paces) return `Sans temps visé : effort RPE ${rpe[0]}-${rpe[1]}.`
  const range = (a: number, b: number) => `${formatPace(Math.min(a, b))} à ${formatPace(Math.max(a, b))} min/km`
  const suffix = paces.indicative ? ' (indicatif : la conversion est moins fiable sur marathon)' : ''
  switch (type) {
    case 'footing':
    case 'sortie-longue':
      return `Allure : ${range(paces.easy[0], paces.easy[1])}${suffix}.`
    case 'seuil':
      return `Allure des blocs : ${range(paces.threshold[0], paces.threshold[1])}${suffix}.`
    case 'fractionne':
      return `Allure des répétitions : ${formatPace(paces.interval)} min/km${suffix}.`
    default:
      return `Allure de l’épreuve : ${formatPace(paces.race)} min/km${suffix}.`
  }
}

export interface ComposeRunInput {
  date: string
  run: PlannedRun
  pilot: PilotRace
  /** Numéro de semaine ISO : fait tourner les ateliers Hyrox. */
  rotation: number
  /** Semaine allégée de base. */
  baseDeload: boolean
  context?: PlanContext
  /** Raisons de placement fournies par buildWeek. */
  reasons?: PlanReason[]
}

/** Raison de phase, commune aux séances de course de la semaine. */
export function phaseReason(pilot: PilotRace): PlanReason {
  const name = raceName(pilot.race)
  if (pilot.phase === 'epreuve') return reason('objectif-epreuve', `Semaine de ${name} : séances raccourcies, intensité gardée.`)
  const weeks = pilot.weeksToRace
  return reason(
    `objectif-${pilot.phase}`,
    `${name} dans ${weeks} semaine${weeks > 1 ? 's' : ''} : phase ${RACE_PHASE_LABELS[pilot.phase].toLowerCase()}.`,
  )
}

/**
 * Séance de course ou d'Hyrox. Sous alerte de charge (RC-6.4), une séance de qualité devient un footing ; le RPE est plafonné
 * par le contexte.
 */
export function composeRun(input: ComposeRunInput): Session {
  const { pilot, context } = input
  let run = input.run
  const extra: PlanReason[] = []
  if (run.quality && context?.lightConditioning) {
    run = { type: 'footing', durationMin: Math.min(run.durationMin, RUN_SESSIONS.footing.durationMin), quality: false }
    extra.push(reason('course-allegee', 'Charge élevée : séance intense remplacée par un footing facile.'))
  }
  const def = RUN_SESSIONS[run.type]
  const rpeRange: [number, number] = run.type === 'allure' ? RACE_PACE_RPE[pilot.category] : def.rpe
  const rpe = capRpe(rpeRange[1], context)
  const paces = trainingPaces(pilot.race)
  const slot = SLOT_BY_TYPE[run.type]
  const exercises: PrescribedExercise[] = []
  let structure = def.structure
  if (run.type === 'allure' && pilot.category in RACE_PACE_BLOCKS) {
    structure = `${structure} ${RACE_PACE_BLOCKS[pilot.category as keyof typeof RACE_PACE_BLOCKS]}`
  }

  if (run.type === 'hyrox-enchainement') {
    // Tours de « 1 km + atelier réduit » : 3 à 6 selon la durée de la séance (affûtage : moins de tours, même allure).
    const rounds = Math.max(3, Math.min(6, Math.round((run.durationMin - 10) / 8)))
    const first = (((input.rotation * 2) % HYROX_STATIONS.length) + HYROX_STATIONS.length) % HYROX_STATIONS.length
    const stations = [HYROX_STATIONS[first]!, HYROX_STATIONS[(first + 1) % HYROX_STATIONS.length]!]
    exercises.push({
      exerciseId: def.exerciseId,
      block: 'conditionnement',
      prescription: { sets: rounds, reps: 5, unit: 'min', targetRpe: rpe },
      note: `1 km par tour. ${paceNote(run.type, paces, rpeRange)}`,
    })
    for (const id of stations) {
      exercises.push({
        exerciseId: id,
        block: 'conditionnement',
        prescription: { sets: Math.ceil(rounds / 2), reps: 2, unit: 'min', targetRpe: rpe },
        note: 'Atelier réduit, enchaîné juste après le kilomètre, en alternance avec l’autre atelier.',
      })
    }
  } else {
    exercises.push({
      exerciseId: def.exerciseId,
      block: 'conditionnement',
      prescription: { sets: 1, reps: run.durationMin, unit: 'min', targetRpe: rpe },
      note: `${structure} ${paceNote(run.type, paces, rpeRange)}`,
    })
  }

  const reasons: PlanReason[] = [...(input.reasons ?? []), phaseReason(pilot), ...extra]
  if (input.baseDeload) reasons.push(reason('course-semaine-allegee', 'Semaine allégée de course : volume réduit de 30 % pour assimiler.'))
  if (pilot.phase === 'affutage' || pilot.phase === 'epreuve') {
    reasons.push(reason('course-affutage', 'Affûtage : moins de volume, même allure, pour arriver frais le jour J.'))
  }
  reasons.push(...contextReasons(input.date, context))
  const warmup = getWarmup('court')
  return {
    id: sessionId(input.date, slot),
    date: input.date,
    kind: 'course',
    slot,
    title: run.type === 'allure' ? `Allure ${raceKindLabel(pilot.race.kind).toLowerCase()}` : def.title,
    focus: `${raceName(pilot.race)} · ${RACE_PHASE_LABELS[pilot.phase].toLowerCase()}`,
    durationMin: run.durationMin,
    maxRpe: rpe,
    optional: false,
    warmup: { version: 'court', durationMin: totalDurationMin(warmup) },
    exercises,
    accents: [],
    deload: input.baseDeload,
    status: 'prevue',
    logId: null,
    reasons,
  }
}

export interface ComposeRaceInput {
  date: string
  race: RaceLite
  category: RaceCategory
  context?: PlanContext
}

/** L'épreuve elle-même : sa durée (temps visé ou estimation) compte dans la charge du jour une fois la séance terminée. */
export function composeRace(input: ComposeRaceInput): Session {
  const { race, category } = input
  const durationMin = race.targetTimeSec !== null ? Math.round(race.targetTimeSec / 60) : DEFAULT_RACE_MIN[category]
  const paces = trainingPaces(race)
  const goal = race.targetTimeSec !== null ? `Objectif ${formatRaceTime(race.targetTimeSec)}.` : 'Pas de temps visé : pars prudemment et accélère si tout va bien.'
  const pace = paces ? ` Allure visée : ${formatPace(paces.race)} min/km${paces.indicative ? ' (indicatif)' : ''}.` : ''
  const exerciseId = race.kind === 'hyrox' ? 'hyrox-run' : 'run-race-pace'
  const warmup = getWarmup('court')
  return {
    id: sessionId(input.date, 'epreuve'),
    date: input.date,
    kind: 'course',
    slot: 'epreuve',
    title: raceName(race),
    focus: 'jour de l’épreuve',
    durationMin,
    maxRpe: capRpe(9, input.context),
    optional: false,
    warmup: { version: 'court', durationMin: totalDurationMin(warmup) },
    exercises: [
      {
        exerciseId,
        block: 'conditionnement',
        prescription: { sets: 1, reps: durationMin, unit: 'min', targetRpe: capRpe(9, input.context) },
        note: `${goal}${pace} Après l’arrivée, note ton RPE et ta durée : l’épreuve compte dans ta charge.`,
      },
    ],
    accents: [],
    deload: false,
    status: 'prevue',
    logId: null,
    reasons: [reason('epreuve-jour', `Jour de ${raceName(race)} : bonne course !`), ...contextReasons(input.date, input.context)],
  }
}
