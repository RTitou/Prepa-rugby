import type { RaceLite } from '../../types/objective'
import { raceKindLabel } from '../../types/objective'
import type { WeekFlag } from '../../types/plan'
import {
  BASE_DELOAD_EVERY_WEEKS,
  BASE_DELOAD_FACTOR,
  LONG_RACE_IN_SEASON,
  LONG_RACE_MATCH_AFTER_DAYS,
  LONGEST_RUN_INCREASE_MAX,
  LONG_RACES,
  QUALITY_SESSIONS_MAX,
  QUALITY_SESSIONS_MAX_SPECIFIC_NO_MATCH,
  RACE_MATCH_CONFLICT_HOURS,
  RACE_PLANS,
  RUN_SESSIONS_PER_WEEK,
  WEEKLY_RUN_VOLUME_INCREASE_MAX,
  raceCategory,
  type CountedPhase,
  type RaceCategory,
  type RacePlan,
} from '../../reference/objectives/phases'
import { LONG_RUN_MIN, QUALITY_BY_PHASE, RUN_SESSIONS, type RunSessionType } from '../../reference/objectives/runSessions'
import { addDays, diffDays, mondayOf } from '../dates'
import { hoursBetween, weekHasMatch, type MatchLite } from '../matchDay'

/*
 * Périodisation vers une épreuve parallèle (veille objectifs parallèles § 1, § 2 et § 4). Fonctions pures : elles ne lisent ni la
 * base ni l'horloge. Une seule épreuve pilote la semaine : la prochaine dont l'horizon de préparation couvre la semaine.
 */

/** Durée minimale d'un footing ou d'une séance raccourcie (minutes) : en dessous, la séance est retirée. */
const MIN_RUN_MIN = 20
const MIN_QUALITY_MIN = 25

export interface PilotRace {
  race: RaceLite
  category: RaceCategory
  plan: RacePlan
  /** Semaines avant la semaine de l'épreuve (0 = semaine de l'épreuve). */
  weeksToRace: number
  phase: CountedPhase
}

function raceMonday(race: RaceLite): string {
  return mondayOf(race.date)
}

function weeksBetween(weekStart: string, race: RaceLite): number {
  return Math.round(diffDays(weekStart, raceMonday(race)) / 7)
}

/** Phase d'une semaine située `n` semaines avant la semaine de l'épreuve, ou null hors de l'horizon. */
export function phaseAt(plan: RacePlan, n: number): CountedPhase | null {
  if (n < 0 || n >= plan.horizonWeeks) return null
  if (n === 0) return 'epreuve'
  if (n <= plan.weeks.affutage) return 'affutage'
  if (n <= plan.weeks.affutage + plan.weeks.specifique) return 'specifique'
  return 'base'
}

/** Épreuve pilote de la semaine : la plus proche à venir dont l'horizon couvre la semaine ; null sinon. */
export function pilotRace(weekStart: string, races: readonly RaceLite[]): PilotRace | null {
  const upcoming = races.filter((r) => raceMonday(r) >= weekStart).sort((a, b) => a.date.localeCompare(b.date))
  for (const race of upcoming) {
    const category = raceCategory(race.kind, race.distanceKm)
    const plan = RACE_PLANS[category]
    const n = weeksBetween(weekStart, race)
    const phase = phaseAt(plan, n)
    if (phase) return { race, category, plan, weeksToRace: n, phase }
  }
  return null
}

export interface RaceRecovery {
  race: RaceLite
  category: RaceCategory
  /** Dernier jour (inclus) sans course intense ni force lourde du bas du corps. */
  noIntenseUntil: string
  /** Premier jour où la course légère reprend. */
  easyRunFrom: string
}

/** Récupération d'une épreuve passée qui touche la semaine (la plus récente) ; null sinon. */
export function raceRecovery(weekStart: string, races: readonly RaceLite[]): RaceRecovery | null {
  const past = races.filter((r) => r.date < weekStart || (r.date >= weekStart && r.date <= addDays(weekStart, 6)))
  const sorted = [...past].sort((a, b) => b.date.localeCompare(a.date))
  for (const race of sorted) {
    const category = raceCategory(race.kind, race.distanceKm)
    const plan = RACE_PLANS[category]
    const noIntenseUntil = addDays(race.date, plan.noIntenseDaysAfter)
    if (noIntenseUntil >= weekStart) return { race, category, noIntenseUntil, easyRunFrom: addDays(race.date, plan.easyRunFromDay) }
  }
  return null
}

/** Séance de course prévue (avant placement dans les jours). */
export interface PlannedRun {
  type: RunSessionType
  durationMin: number
  quality: boolean
}

export interface RaceWeekPlan {
  pilot: PilotRace
  runs: PlannedRun[]
  /** Facteur de volume de la semaine (affûtage, semaine allégée de base), 1 sinon. */
  volumeFactor: number
  /** Semaine allégée de base (volume ×0,7). */
  baseDeload: boolean
}

function plannedFor(
  pilot: Pick<PilotRace, 'category' | 'plan' | 'phase'> & { weeksToRace: number },
  hasMatch: boolean,
  offseason: boolean,
  weeksSinceStart: number,
  /** Plus longue sortie des 4 semaines précédentes (minutes), null s'il n'y en a pas. */
  longestRecent: number | null,
): Omit<RaceWeekPlan, 'pilot'> {
  const { category, plan, phase, weeksToRace } = pilot
  let count = RUN_SESSIONS_PER_WEEK[hasMatch ? 'avecMatch' : 'sansMatch'][phase]
  const long = LONG_RACES.includes(category) && !offseason
  if (long) count = Math.min(count, LONG_RACE_IN_SEASON.maxRunSessions)

  // Facteur de volume : affûtage (une valeur par semaine d'affûtage puis la semaine de l'épreuve), semaine allégée de base.
  const taperWeeks = plan.weeks.affutage + plan.weeks.epreuve
  let volumeFactor = 1
  if (phase === 'affutage' || phase === 'epreuve') volumeFactor = plan.taperVolume[taperWeeks - 1 - weeksToRace] ?? 1
  const baseDeload = phase === 'base' && (weeksSinceStart + 1) % BASE_DELOAD_EVERY_WEEKS === 0
  if (baseDeload) volumeFactor = BASE_DELOAD_FACTOR

  const quality = QUALITY_BY_PHASE[category][phase]
  const qualityMax = phase === 'specifique' && !hasMatch ? QUALITY_SESSIONS_MAX_SPECIFIC_NO_MATCH : QUALITY_SESSIONS_MAX
  const runs: PlannedRun[] = []
  // Semaine avec match : le match est l'effort intense et la semaine est pleine (club, musculation, MD-1, MD+1). La course y reste
  // en footings faciles, plaçables à MD-2 ; qualité et sortie longue vont dans les semaines sans match, à la place du
  // conditionnement rugby (choix de conception, niveau C : la veille ne tranche pas).
  const qualityCount = hasMatch ? 0 : Math.min(qualityMax, count, quality.length)
  for (let i = 0; i < qualityCount; i++) {
    const def = RUN_SESSIONS[quality[i]!]
    runs.push({ type: def.type, durationMin: Math.max(MIN_QUALITY_MIN, Math.round(def.durationMin * volumeFactor)), quality: true })
  }
  if (runs.length < count && phase !== 'epreuve' && !hasMatch) {
    const bounds = LONG_RUN_MIN[category]
    let max = bounds.max
    if (long) max = Math.min(max, LONG_RACE_IN_SEASON.longRunMaxMin[category as 'marathon' | 'trail-long'])
    // Frandsen 2025 : une sortie ne dépasse pas de plus de 10 % la plus longue des semaines récentes.
    const grown = longestRecent === null ? bounds.start : Math.min(max, Math.max(bounds.start, longestRecent * (1 + LONGEST_RUN_INCREASE_MAX)))
    runs.push({ type: 'sortie-longue', durationMin: Math.max(MIN_RUN_MIN, Math.round(grown * volumeFactor)), quality: false })
  }
  while (runs.length < count) {
    runs.push({ type: 'footing', durationMin: Math.max(MIN_RUN_MIN, Math.round(RUN_SESSIONS.footing.durationMin * volumeFactor)), quality: false })
  }
  return { runs, volumeFactor, baseDeload }
}

const total = (runs: readonly PlannedRun[]) => runs.reduce((s, r) => s + r.durationMin, 0)
/** Course facile ajoutée (footing, sortie longue) : la qualité remplace le conditionnement rugby, déjà fait en course. */
const easyTotal = (runs: readonly PlannedRun[]) => total(runs.filter((r) => !r.quality))

/** Ramène la course facile sous un plafond : footings raccourcis puis retirés, puis sortie longue raccourcie (20 min au moins). */
function capEasy(runs: PlannedRun[], cap: number): PlannedRun[] {
  const out = runs.map((r) => ({ ...r }))
  let excess = easyTotal(out) - cap
  for (const type of ['footing', 'sortie-longue'] as const) {
    for (let i = out.length - 1; i >= 0 && excess > 0; i--) {
      const r = out[i]!
      if (r.type !== type) continue
      const floor = type === 'footing' ? 0 : MIN_RUN_MIN
      const cut = Math.max(0, Math.min(excess, r.durationMin - floor))
      r.durationMin -= cut
      excess -= cut
    }
  }
  return out.filter((r) => r.quality || r.durationMin >= MIN_RUN_MIN)
}

/** Plafond du volume total (épreuves longues en saison) : course facile d'abord, puis seconde qualité retirée. */
function capTotal(runs: PlannedRun[], cap: number): PlannedRun[] {
  let out = capEasy(runs, Math.max(0, cap - total(runs.filter((r) => r.quality))))
  while (total(out) > cap && out.filter((r) => r.quality).length > 1) {
    out = out.filter((_, i) => i !== out.map((r) => r.quality).lastIndexOf(true))
  }
  return out
}

/**
 * Séances de course de la semaine pour l'épreuve pilote. La progression part de la semaine de saisie de l'épreuve (ou du début de
 * l'horizon si elle a été saisie plus tôt) : volume hebdomadaire +10 % au plus par rapport au plus gros des 4 semaines précédentes,
 * sortie longue +10 % au plus d'une semaine à l'autre, plafonds des épreuves longues en saison.
 */
export function raceWeekPlan(
  weekStart: string,
  races: readonly RaceLite[],
  matches: readonly MatchLite[],
  offseason = false,
): RaceWeekPlan | null {
  const pilot = pilotRace(weekStart, races)
  if (!pilot) return null
  const horizonStart = addDays(raceMonday(pilot.race), -7 * (pilot.plan.horizonWeeks - 1))
  const created = mondayOf(pilot.race.createdOn)
  const start = created > horizonStart ? created : horizonStart
  const startN = Math.min(pilot.plan.horizonWeeks - 1, Math.max(pilot.weeksToRace, weeksBetween(start, pilot.race)))

  // Semaines nominales depuis le départ jusqu'à celle-ci (même calcul pour chacune : déterministe).
  const easyHistory: number[] = []
  const longHistory: number[] = []
  let current: Omit<RaceWeekPlan, 'pilot'> | null = null
  for (let n = startN; n >= pilot.weeksToRace; n--) {
    const monday = addDays(raceMonday(pilot.race), -7 * n)
    const phase = phaseAt(pilot.plan, n)!
    const hasMatch = weekHasMatch(monday, matches)
    const recentLong = longHistory.slice(-4).filter((m) => m > 0)
    const week = plannedFor({ ...pilot, phase, weeksToRace: n }, hasMatch, offseason, startN - n, recentLong.length ? Math.max(...recentLong) : null)
    let runs = week.runs
    // Nielsen 2014, Damsted 2019 : la course facile ajoutée monte de 10 % au plus par rapport au plus gros des 4 semaines précédentes.
    const recentEasy = easyHistory.slice(-4)
    if (recentEasy.length > 0 && phase !== 'affutage' && phase !== 'epreuve') {
      runs = capEasy(runs, Math.max(MIN_RUN_MIN, Math.max(...recentEasy) * (1 + WEEKLY_RUN_VOLUME_INCREASE_MAX)))
    }
    if (LONG_RACES.includes(pilot.category) && !offseason) runs = capTotal(runs, LONG_RACE_IN_SEASON.maxWeeklyRunMin)
    runs = runs.map((r) => ({ ...r, durationMin: Math.round(r.durationMin) }))
    easyHistory.push(easyTotal(runs))
    longHistory.push(runs.find((r) => r.type === 'sortie-longue')?.durationMin ?? 0)
    current = { ...week, runs }
  }
  return { pilot, ...current! }
}

function flag(code: string, text: string, dates: string[]): WeekFlag {
  return { code, text, source: 'objectif', dates }
}

function raceName(race: RaceLite): string {
  return race.name ?? raceKindLabel(race.kind)
}

/**
 * Signalements de la semaine liés aux épreuves : épreuve et match à moins de 72 h, match dans les 7 jours après une épreuve
 * longue, épreuve longue en saison de rugby, et épreuves qui se chevauchent.
 */
export function raceFlags(weekStart: string, races: readonly RaceLite[], matches: readonly MatchLite[], offseason = false): WeekFlag[] {
  const end = addDays(weekStart, 6)
  const out: WeekFlag[] = []
  for (const race of races) {
    if (race.date < weekStart || race.date > end) continue
    const category = raceCategory(race.kind, race.distanceKm)
    const asMatch: MatchLite = { date: race.date, time: null }
    for (const m of matches) {
      const hours = Math.abs(hoursBetween(asMatch, m))
      if (hours < RACE_MATCH_CONFLICT_HOURS) {
        out.push(flag('epreuve-match-rapproches', `${raceName(race)} et un match à moins de ${RACE_MATCH_CONFLICT_HOURS} h : récupération privilégiée autour des deux.`, [race.date, m.date].sort()))
      } else if (LONG_RACES.includes(category) && m.date > race.date && diffDays(race.date, m.date) <= LONG_RACE_MATCH_AFTER_DAYS) {
        out.push(flag('epreuve-longue-match-apres', `Match ${diffDays(race.date, m.date)} jours après ${raceName(race)} : la récupération d’une épreuve longue prend 1 à 2 semaines.`, [race.date, m.date]))
      }
    }
  }
  const pilot = pilotRace(weekStart, races)
  if (pilot) {
    if (LONG_RACES.includes(pilot.category) && !offseason) {
      out.push(
        flag(
          'epreuve-longue-saison',
          `${raceName(pilot.race)} en pleine saison de rugby : course plafonnée à ${LONG_RACE_IN_SEASON.maxRunSessions} séances et ${LONG_RACE_IN_SEASON.maxWeeklyRunMin / 60} h par semaine ; vise plutôt de finir qu’un chrono.`,
          [pilot.race.date],
        ),
      )
    }
    // Autres épreuves à venir dont la préparation couvre aussi cette semaine : une seule est suivie (la plus proche).
    const others = races.filter(
      (r) => r !== pilot.race && r.date > pilot.race.date && phaseAt(RACE_PLANS[raceCategory(r.kind, r.distanceKm)], weeksBetween(weekStart, r)) !== null,
    )
    if (others.length > 0) {
      out.push(
        flag(
          'epreuves-chevauchement',
          `${others.map(raceName).join(', ')} pendant la préparation de ${raceName(pilot.race)} : seule la préparation de ${raceName(pilot.race)} est suivie.`,
          [...others.map((r) => r.date), pilot.race.date],
        ),
      )
    }
  }
  return out
}
