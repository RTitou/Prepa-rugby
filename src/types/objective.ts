import type { SyncFields, WithoutSync } from './sync'

/** Épreuve parallèle au rugby que le joueur prépare. */
export type RaceKind = '10km' | 'semi' | 'marathon' | 'trail' | 'hyrox'

export const RACE_KINDS: readonly { value: RaceKind; label: string; description: string }[] = [
  { value: '10km', label: '10 km', description: 'Course sur route de 10 km.' },
  { value: 'semi', label: 'Semi-marathon', description: '21,1 km sur route.' },
  { value: 'marathon', label: 'Marathon', description: '42,2 km sur route : long à préparer en pleine saison de rugby.' },
  { value: 'trail', label: 'Trail', description: 'Course nature, avec sa distance et son dénivelé positif.' },
  { value: 'hyrox', label: 'Hyrox', description: '8 × 1 km de course, chacun suivi d’un atelier (ski-erg, traîneau, wall balls…).' },
]

export function raceKindLabel(kind: RaceKind): string {
  return RACE_KINDS.find((k) => k.value === kind)?.label ?? kind
}

/** Distance officielle des épreuves sur route, en km (trail : distance saisie ; Hyrox : 8 km de course). */
export const ROAD_DISTANCE_KM: Record<Exclude<RaceKind, 'trail'>, number> = {
  '10km': 10,
  semi: 21.0975,
  marathon: 42.195,
  hyrox: 8,
}

/** Catégorie Hyrox : fixe les charges des ateliers (format officiel, hyrox.com). */
export type HyroxDivision = 'open-femmes' | 'open-hommes' | 'pro-femmes' | 'pro-hommes'

export const HYROX_DIVISIONS: readonly { value: HyroxDivision; label: string }[] = [
  { value: 'open-femmes', label: 'Open femmes' },
  { value: 'open-hommes', label: 'Open hommes' },
  { value: 'pro-femmes', label: 'Pro femmes' },
  { value: 'pro-hommes', label: 'Pro hommes' },
]

/**
 * Épreuve parallèle : une ligne par épreuve (passées comprises, pour l'historique). Champs non indexés hors `date` ;
 * prête pour la synchronisation (dernier écrit gagnant par ligne).
 */
export interface RaceObjective extends SyncFields {
  kind: RaceKind
  /** Date locale de l'épreuve, AAAA-MM-JJ. */
  date: string
  /** Nom libre (« Semi de Lyon ») ; null si aucun. */
  name: string | null
  /** Temps visé en secondes ; null = pas de temps visé (intensité au RPE). */
  targetTimeSec: number | null
  /** Trail seulement : distance en km (obligatoire pour un trail, null sinon). */
  distanceKm: number | null
  /** Trail seulement : dénivelé positif en m (facultatif). */
  elevationM: number | null
  /** Hyrox seulement : catégorie (facultative). */
  hyroxDivision: HyroxDivision | null
  /**
   * Jour de la saisie (AAAA-MM-JJ), fixé à l'ajout. Point de départ de la progression du volume de course : une épreuve saisie
   * tard ne démarre pas sur un volume qui suppose des semaines de préparation déjà faites.
   */
  createdOn: string
}

/** Saisie d'une épreuve : `createdOn` est fixé par le dépôt. */
export type RaceObjectiveInput = Omit<WithoutSync<RaceObjective>, 'createdOn'>

/** Épreuve telle que lue par le moteur (entre dans l'empreinte de la semaine). */
export type RaceLite = Pick<RaceObjective, 'kind' | 'date' | 'name' | 'targetTimeSec' | 'distanceKm' | 'createdOn'>
