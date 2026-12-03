import type { RaceKind } from '../../types/objective'

/*
 * Périodisation vers une épreuve parallèle : valeurs de la veille du 2026-12-03
 * (aidd_docs/tasks/2026_12/2026_12_03_objectifs-paralleles/veille-objectifs-paralleles.md, § 1, § 2, § 4 et table § 6).
 * Presque toutes sont des choix prudents de pratique de terrain (niveau C) : aucune étude ne porte sur des joueurs de rugby
 * qui préparent une course ou un Hyrox. Seul l'affûtage repose sur des méta-analyses (niveau A).
 */

/** Phase de préparation d'une semaine par rapport à l'épreuve. */
export type RacePhase = 'base' | 'specifique' | 'affutage' | 'epreuve' | 'recuperation'

export const RACE_PHASE_LABELS: Record<RacePhase, string> = {
  base: 'Base',
  specifique: 'Spécifique',
  affutage: 'Affûtage',
  epreuve: 'Semaine de l’épreuve',
  recuperation: 'Récupération',
}

/** Famille d'épreuve utilisée par les règles : le trail se range en court ou long selon sa distance. */
export type RaceCategory = '10km' | 'semi' | 'marathon' | 'trail-court' | 'trail-long' | 'hyrox'

/** Au-delà de cette distance (km), un trail est « long » (choix de conception, niveau C). */
export const TRAIL_LONG_FROM_KM = 30

export function raceCategory(kind: RaceKind, distanceKm: number | null): RaceCategory {
  if (kind === 'trail') return distanceKm !== null && distanceKm > TRAIL_LONG_FROM_KM ? 'trail-long' : 'trail-court'
  return kind
}

/** Épreuves longues : plafonds de course propres et affûtage de 3 semaines. */
export const LONG_RACES: readonly RaceCategory[] = ['marathon', 'trail-long']

export interface RacePlan {
  /** Durée de préparation conseillée, en semaines (semaine de l'épreuve comprise). */
  horizonWeeks: number
  /** En dessous, plan raccourci avec avertissement. */
  minWeeks: number
  /**
   * Semaines par phase à l'horizon conseillé. Horizon plus court : les semaines sont retirées de la base d'abord, puis du
   * spécifique, jamais de l'affûtage ni de la semaine de l'épreuve.
   */
  weeks: { base: number; specifique: number; affutage: number; epreuve: number }
  /**
   * Volume de course pendant l'affûtage, en fraction du volume habituel : une valeur par semaine d'affûtage, puis la semaine
   * de l'épreuve (Bosquet 2007 ; méta-analyse 2023 : −41 à −60 %, intensité et fréquence maintenues).
   */
  taperVolume: number[]
  /** Dernière force lourde du bas du corps au plus tard ce nombre de jours avant l'épreuve. */
  lastHeavyLegsDaysBefore: number
  /** Jours après l'épreuve sans course intense ni force lourde du bas du corps. */
  noIntenseDaysAfter: number
  /** Jour (après l'épreuve) où la course légère reprend : J+n. */
  easyRunFromDay: number
  sourceIds: string[]
}

const TAPER_2 = [0.6, 0.4]
const TAPER_3 = [0.8, 0.6, 0.4]
const TAPER_SOURCES = ['bosquet-2007', 'taper-endurance-2023']

export const RACE_PLANS: Record<RaceCategory, RacePlan> = {
  '10km': {
    horizonWeeks: 8,
    minWeeks: 6,
    weeks: { base: 3, specifique: 3, affutage: 1, epreuve: 1 },
    taperVolume: TAPER_2,
    lastHeavyLegsDaysBefore: 2,
    noIntenseDaysAfter: 3,
    easyRunFromDay: 2,
    sourceIds: ['veille-objectifs-paralleles', ...TAPER_SOURCES],
  },
  semi: {
    horizonWeeks: 12,
    minWeeks: 8,
    weeks: { base: 5, specifique: 5, affutage: 1, epreuve: 1 },
    taperVolume: TAPER_2,
    lastHeavyLegsDaysBefore: 4,
    noIntenseDaysAfter: 5,
    easyRunFromDay: 4,
    sourceIds: ['veille-objectifs-paralleles', ...TAPER_SOURCES],
  },
  marathon: {
    horizonWeeks: 16,
    minWeeks: 12,
    weeks: { base: 6, specifique: 7, affutage: 2, epreuve: 1 },
    taperVolume: TAPER_3,
    lastHeavyLegsDaysBefore: 4,
    noIntenseDaysAfter: 10,
    easyRunFromDay: 7,
    sourceIds: ['veille-objectifs-paralleles', 'recup-marathon-2017', ...TAPER_SOURCES],
  },
  'trail-court': {
    horizonWeeks: 12,
    minWeeks: 8,
    weeks: { base: 5, specifique: 5, affutage: 1, epreuve: 1 },
    taperVolume: TAPER_2,
    lastHeavyLegsDaysBefore: 4,
    noIntenseDaysAfter: 5,
    easyRunFromDay: 4,
    sourceIds: ['veille-objectifs-paralleles', ...TAPER_SOURCES],
  },
  'trail-long': {
    horizonWeeks: 16,
    minWeeks: 12,
    weeks: { base: 6, specifique: 7, affutage: 2, epreuve: 1 },
    taperVolume: TAPER_3,
    lastHeavyLegsDaysBefore: 4,
    noIntenseDaysAfter: 10,
    easyRunFromDay: 7,
    sourceIds: ['veille-objectifs-paralleles', 'recup-marathon-2017', ...TAPER_SOURCES],
  },
  hyrox: {
    horizonWeeks: 10,
    minWeeks: 6,
    weeks: { base: 4, specifique: 4, affutage: 1, epreuve: 1 },
    taperVolume: TAPER_2,
    lastHeavyLegsDaysBefore: 2,
    noIntenseDaysAfter: 3,
    easyRunFromDay: 2,
    sourceIds: ['veille-objectifs-paralleles', 'hyrox-format', ...TAPER_SOURCES],
  },
}

/** Phases qui comptent les séances de course de la semaine (la récupération suit `easyRunFromDay`). */
export type CountedPhase = Exclude<RacePhase, 'recuperation'>

/**
 * Séances de course par semaine, EN PLUS du rugby (§ 2.2 ; niveau C). La séance de qualité remplace le conditionnement rugby.
 * Semaine de l'épreuve : l'épreuve elle-même s'ajoute à ce nombre.
 */
export const RUN_SESSIONS_PER_WEEK: Record<'avecMatch' | 'sansMatch', Record<CountedPhase, number>> = {
  avecMatch: { base: 1, specifique: 2, affutage: 2, epreuve: 1 },
  sansMatch: { base: 2, specifique: 3, affutage: 3, epreuve: 2 },
}

/** Séances de qualité (intenses) par semaine : 1 au plus, 2 en phase spécifique d'une semaine sans match (Seiler 2010). */
export const QUALITY_SESSIONS_MAX = 1
export const QUALITY_SESSIONS_MAX_SPECIFIC_NO_MATCH = 2

/** Part minimale de course facile, en temps (Seiler 2010 ; Stöggl & Sperlich 2014). */
export const EASY_SHARE_MIN = 0.8

/** Progression maximale du volume hebdomadaire de course, en minutes (Nielsen 2014 ; Damsted 2018, 2019 ; niveau B). */
export const WEEKLY_RUN_VOLUME_INCREASE_MAX = 0.1
/** Semaine allégée de course en base : volume ×0,7 toutes les 4 semaines (niveau C, comme la décharge de musculation). */
export const BASE_DELOAD_EVERY_WEEKS = 4
export const BASE_DELOAD_FACTOR = 0.7
/** Une sortie ne dépasse pas de plus de 10 % la plus longue des 30 derniers jours (Frandsen 2025 ; fenêtre à revérifier). */
export const LONGEST_RUN_INCREASE_MAX = 0.1
export const LONGEST_RUN_WINDOW_DAYS = 30

/** Marathon et trail long en saison de rugby : plafonds prudents (niveau C) et avertissement. */
export const LONG_RACE_IN_SEASON = {
  maxRunSessions: 3,
  maxWeeklyRunMin: 240,
  longRunMaxMin: { marathon: 150, 'trail-long': 180 } as Record<'marathon' | 'trail-long', number>,
} as const

/** Course et force lourde du bas du corps le même jour : musculation d'abord, au moins 6 h d'écart (Robineau 2016). */
export const SAME_DAY_MIN_GAP_HOURS = 6

/** Affûtage : musculation du bas du corps à 50 % des séries, RPE −1 ; haut du corps inchangé (transposition, niveau C). */
export const TAPER_LOWER_BODY_SETS_FACTOR = 0.5
export const TAPER_LOWER_BODY_RPE_DELTA = -1

/** Épreuve et match à moins de 72 h : avertissement et mode récupération ; épreuve longue : match dans les 7 jours après. */
export const RACE_MATCH_CONFLICT_HOURS = 72
export const LONG_RACE_MATCH_AFTER_DAYS = 7

/** Hyrox : environ 60 % du temps total en course (Brandt 2025, n = 11) ; pas d'allure calculée depuis un temps visé. */
export const HYROX_RUN_SHARE = 0.6
