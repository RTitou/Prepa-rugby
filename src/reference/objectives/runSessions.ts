import type { RaceCategory, RacePhase } from './phases'

/*
 * Séances types de course et d'Hyrox (veille objectifs parallèles § 2.2, § 2.4 et § 3). Les formats (séries, durées, RPE)
 * sont de la pratique de terrain (niveau C) ; la répartition facile / intense suit Seiler 2010 (niveau A) et le cadre de
 * programmation de l'intermittent Buchheit & Laursen 2013 (niveau A).
 */

export type RunSessionType = 'footing' | 'sortie-longue' | 'seuil' | 'fractionne' | 'allure' | 'cotes' | 'hyrox-enchainement'

export interface RunSessionDef {
  type: RunSessionType
  /** Exercice de la bibliothèque (catégorie « course », ou « conditionnement » pour l'Hyrox). */
  exerciseId: string
  title: string
  /** Séance intense : compte dans le plafond de qualité et remplace le conditionnement rugby. */
  quality: boolean
  /** Durée totale par défaut, échauffement et retour au calme compris (minutes). */
  durationMin: number
  /** RPE cible (0-10) sans temps visé. */
  rpe: [number, number]
  /** Structure affichée au joueur. */
  structure: string
  sourceIds: string[]
}

const FIELD = ['veille-objectifs-paralleles']

export const RUN_SESSIONS: Record<RunSessionType, RunSessionDef> = {
  footing: {
    type: 'footing',
    exerciseId: 'run-easy',
    title: 'Footing',
    quality: false,
    durationMin: 40,
    rpe: [3, 4],
    structure: 'Course continue à allure facile : tu peux parler en phrases complètes.',
    sourceIds: ['seiler-2010', ...FIELD],
  },
  'sortie-longue': {
    type: 'sortie-longue',
    exerciseId: 'run-long',
    title: 'Sortie longue',
    quality: false,
    durationMin: 60,
    rpe: [3, 4],
    structure: 'Course continue à allure facile ; la durée monte de 10 % au plus d’une semaine à l’autre.',
    sourceIds: ['seiler-2010', 'frandsen-2025', ...FIELD],
  },
  seuil: {
    type: 'seuil',
    exerciseId: 'run-tempo',
    title: 'Seuil',
    quality: true,
    durationMin: 45,
    rpe: [6, 7],
    structure: '15 min de footing, puis 2 à 3 × 8 à 10 min au seuil avec 2 min de trot, puis 10 min de retour au calme.',
    sourceIds: ['buchheit-laursen-2013', ...FIELD],
  },
  fractionne: {
    type: 'fractionne',
    exerciseId: 'run-intervals',
    title: 'Fractionné',
    quality: true,
    durationMin: 45,
    rpe: [8, 9],
    structure: '15 min de footing, puis 5 à 6 × 3 min rapides (ou 10 × 1 min) avec autant de trot, puis 10 min de retour au calme.',
    sourceIds: ['buchheit-laursen-2013', ...FIELD],
  },
  allure: {
    type: 'allure',
    exerciseId: 'run-race-pace',
    title: 'Allure de l’épreuve',
    quality: true,
    durationMin: 50,
    rpe: [6, 7],
    structure: '15 min de footing, puis des blocs à l’allure de l’épreuve (voir ci-dessous), puis 10 min de retour au calme.',
    sourceIds: FIELD,
  },
  cotes: {
    type: 'cotes',
    exerciseId: 'run-hills',
    title: 'Côtes',
    quality: true,
    durationMin: 45,
    rpe: [7, 8],
    structure: '15 min de footing, puis 8 à 10 montées de 45 à 60 s, descente en marchant ou en trottinant, puis 10 min de retour au calme.',
    sourceIds: FIELD,
  },
  'hyrox-enchainement': {
    type: 'hyrox-enchainement',
    exerciseId: 'hyrox-run',
    title: 'Enchaînement Hyrox',
    quality: true,
    durationMin: 50,
    rpe: [7, 8],
    structure: '4 à 6 × (1 km à l’allure de l’épreuve, puis un atelier réduit enchaîné sans pause), 2 à 3 min entre les tours.',
    sourceIds: ['hyrox-format', 'brandt-2025', ...FIELD],
  },
}

/** Blocs de l'allure spécifique, par épreuve (trail : pas d'allure, on travaille en côte). */
export const RACE_PACE_BLOCKS: Record<Exclude<RaceCategory, 'trail-court' | 'trail-long'>, string> = {
  '10km': '3 × 2 km à l’allure 10 km, 2 min de trot.',
  semi: '2 à 3 × 3 km à l’allure semi, 2 min de trot.',
  marathon: '2 × 5 km à l’allure marathon, 3 min de trot.',
  hyrox: '4 × 1 km à l’allure prévue pour l’épreuve, 2 min de marche.',
}

/** RPE de l'allure de l'épreuve sans temps visé (§ 2.4 ; niveau C). */
export const RACE_PACE_RPE: Record<RaceCategory, [number, number]> = {
  '10km': [7, 8],
  semi: [6, 7],
  marathon: [5, 6],
  'trail-court': [6, 7],
  'trail-long': [5, 6],
  hyrox: [7, 8],
}

/** Sortie longue : durée de départ et plafond (minutes) par épreuve ; plafonds en saison de LONG_RACE_IN_SEASON (niveau C). */
export const LONG_RUN_MIN: Record<RaceCategory, { start: number; max: number }> = {
  '10km': { start: 50, max: 70 },
  semi: { start: 60, max: 100 },
  marathon: { start: 75, max: 150 },
  'trail-court': { start: 75, max: 120 },
  'trail-long': { start: 90, max: 180 },
  hyrox: { start: 45, max: 60 },
}

/** Séance de qualité de la semaine, par phase et par épreuve, dans l'ordre de préférence (la 2e sert quand il y en a deux). */
export const QUALITY_BY_PHASE: Record<RaceCategory, Record<Exclude<RacePhase, 'recuperation'>, RunSessionType[]>> = {
  '10km': { base: ['seuil'], specifique: ['fractionne', 'allure'], affutage: ['allure'], epreuve: ['allure'] },
  semi: { base: ['seuil'], specifique: ['allure', 'seuil'], affutage: ['allure'], epreuve: ['allure'] },
  marathon: { base: ['seuil'], specifique: ['allure', 'seuil'], affutage: ['allure'], epreuve: ['allure'] },
  'trail-court': { base: ['cotes'], specifique: ['cotes', 'seuil'], affutage: ['cotes'], epreuve: ['seuil'] },
  'trail-long': { base: ['cotes'], specifique: ['cotes', 'seuil'], affutage: ['cotes'], epreuve: ['seuil'] },
  hyrox: { base: ['fractionne'], specifique: ['hyrox-enchainement', 'fractionne'], affutage: ['hyrox-enchainement'], epreuve: ['allure'] },
}

/**
 * Ordre de remplissage des séances de la semaine : la qualité d'abord, puis la sortie longue (pas la semaine de l'épreuve),
 * puis les footings. Quand tout ne rentre pas, c'est le dernier de la liste qui cède (§ 4).
 */
export const RUN_FILL_ORDER: readonly ('qualite' | 'sortie-longue' | 'footing')[] = ['qualite', 'sortie-longue', 'footing']

/** Allure de footing : allure 10 km équivalente + 60 à 90 s/km (niveau C). */
export const EASY_PACE_OFFSET_SEC: [number, number] = [60, 90]

/** Exposant de Riegel (Vickers & Vertosick 2016 : bien calibré jusqu'au semi, sous-estime le marathon). */
export const RIEGEL_EXPONENT = 1.06
/** Épreuves où l'allure convertie n'est qu'indicative (Riegel peu fiable) ; trail et Hyrox : pas d'allure calculée. */
export const PACE_INDICATIVE: readonly RaceCategory[] = ['marathon']
export const NO_COMPUTED_PACE: readonly RaceCategory[] = ['trail-court', 'trail-long', 'hyrox']
