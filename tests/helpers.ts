import { db } from '../src/data/db'
import { saveProfile } from '../src/data/repositories/profileRepo'
import type { ProfileInput } from '../src/types/profile'
import type { BuildWeekInput, ClubLite } from '../src/engine/week-builder/buildWeek'

/** Vide la base fake-indexeddb (et la rouvre) entre deux tests. */
export async function resetDb(): Promise<void> {
  db.close()
  await db.delete()
  await db.open()
}

export const SAMPLE_PROFILE: ProfileInput = {
  age: 27,
  sex: 'homme',
  position: 9,
  heightCm: 178,
  weightKg: 82,
  level: 'federale',
  liftingExperience: '6-24-mois',
}

export async function seedProfile(): Promise<void> {
  await saveProfile(SAMPLE_PROFILE)
}

/* --- Entrées types du moteur de semaine (partagées par les tests du moteur) --- */

/** Lundi de la semaine type des tests du moteur. */
export const WEEK_MONDAY = '2026-10-05'
/** Samedi de match de la semaine type. */
export const WEEK_SAT = '2026-10-10'

export const CLUB_TUE_THU: ClubLite[] = [
  { weekday: 2, intensity: 'lourd', durationMin: 90 },
  { weekday: 4, intensity: 'normal', durationMin: 90 },
]

/** Semaine type : demi de mêlée 6-24 mois, club mardi lourd et jeudi normal, matchs le samedi précédent et le samedi. */
export function buildWeekInput(overrides: Partial<BuildWeekInput> = {}): BuildWeekInput {
  return {
    weekStart: WEEK_MONDAY,
    today: WEEK_MONDAY,
    profile: { position: 9, sex: 'homme', liftingExperience: '6-24-mois' },
    clubDays: CLUB_TUE_THU,
    matches: [
      { date: '2026-10-03', time: null },
      { date: WEEK_SAT, time: null },
    ],
    cycleIndex: 0,
    ...overrides,
  }
}
