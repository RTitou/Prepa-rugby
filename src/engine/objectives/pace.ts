import { ROAD_DISTANCE_KM, type RaceLite } from '../../types/objective'
import { raceCategory, type RaceCategory } from '../../reference/objectives/phases'
import { EASY_PACE_OFFSET_SEC, NO_COMPUTED_PACE, PACE_INDICATIVE, RIEGEL_EXPONENT } from '../../reference/objectives/runSessions'

/*
 * Allures cibles depuis un temps visé (veille objectifs parallèles § 2.4). Riegel : T2 = T1 × (D2 / D1)^1,06, bien calibré
 * jusqu'au semi chez des coureurs amateurs, il sous-estime le marathon (Vickers & Vertosick 2016) : l'allure y est « indicative ».
 * Trail (dénivelé) et Hyrox (ateliers) : pas d'allure calculée, RPE seulement.
 */

export interface TrainingPaces {
  /** Allure de l'épreuve, secondes par km. */
  race: number
  /** Allure 5 km équivalente (fractionné). */
  interval: number
  /** Seuil : entre l'allure 10 km et l'allure semi équivalentes. */
  threshold: [number, number]
  /** Footing : allure 10 km équivalente + 60 à 90 s/km. */
  easy: [number, number]
  /** Conversion peu fiable (marathon). */
  indicative: boolean
}

/** Temps équivalent sur une autre distance (formule de Riegel). */
export function riegel(timeSec: number, fromKm: number, toKm: number): number {
  return timeSec * Math.pow(toKm / fromKm, RIEGEL_EXPONENT)
}

/** Distance de course de l'épreuve en km, ou null quand aucune allure n'a de sens (trail, Hyrox). */
function paceDistanceKm(category: RaceCategory, race: RaceLite): number | null {
  if (NO_COMPUTED_PACE.includes(category)) return null
  return race.kind === 'trail' ? race.distanceKm : ROAD_DISTANCE_KM[race.kind as keyof typeof ROAD_DISTANCE_KM]
}

/** Allures d'entraînement, ou null sans temps visé (ou pour un trail ou un Hyrox). */
export function trainingPaces(race: RaceLite): TrainingPaces | null {
  if (race.targetTimeSec === null) return null
  const category = raceCategory(race.kind, race.distanceKm)
  const km = paceDistanceKm(category, race)
  if (km === null || km <= 0) return null
  const t = race.targetTimeSec
  const per = (d: number) => riegel(t, km, d) / d
  const ten = per(10)
  return {
    race: t / km,
    interval: per(5),
    threshold: [per(10), per(ROAD_DISTANCE_KM.semi)],
    easy: [ten + EASY_PACE_OFFSET_SEC[0], ten + EASY_PACE_OFFSET_SEC[1]],
    indicative: PACE_INDICATIVE.includes(category),
  }
}

/** « 4:59 » : secondes par km arrondies à la seconde. */
export function formatPace(secPerKm: number): string {
  const total = Math.round(secPerKm)
  const min = Math.floor(total / 60)
  const sec = total % 60
  return `${min}:${String(sec).padStart(2, '0')}`
}

/** « 1 h 45 », « 48 min » : durée d'un temps visé. */
export function formatRaceTime(totalSec: number): string {
  const minutes = Math.round(totalSec / 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}
