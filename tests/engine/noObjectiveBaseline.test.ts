import { describe, expect, it } from 'vitest'
import { buildWeek } from '../../src/engine/week-builder/buildWeek'
import { buildWeekInput, WEEK_MONDAY } from '../helpers'

/*
 * Filet de sécurité du chantier « objectifs parallèles » (phase 1) : semaines produites aujourd'hui pour un joueur sans
 * épreuve ni objectif chiffré. Tant qu'aucune épreuve ni objectif n'est saisi, ces semaines ne doivent pas changer.
 * Un instantané qui change est une régression, sauf décision explicite du plan.
 */

const BASE = buildWeekInput()

const CASES = {
  'saison avec match': BASE,
  'saison sans match': buildWeekInput({ matches: [] }),
  'deux matchs rapprochés': buildWeekInput({
    matches: [
      { date: '2026-10-07', time: '20:00' },
      { date: '2026-10-10', time: null },
    ],
    context: { recoveryMode: true },
  }),
  'intersaison semaine 3': buildWeekInput({ matches: [], profile: { ...BASE.profile, programWeek: 3 } }),
  'blessure au genou': buildWeekInput({ context: { injuryZones: ['genou'] } }),
  débutant: buildWeekInput({ matches: [], profile: { ...BASE.profile, liftingExperience: 'moins-6-mois' } }),
  'objectif endurance': buildWeekInput({ matches: [], profile: { ...BASE.profile, goals: { primary: 'endurance', secondary: 'puissance' } } }),
} as const

describe('semaines sans épreuve ni objectif chiffré (instantanés)', () => {
  for (const [name, input] of Object.entries(CASES)) {
    it(name, () => {
      const week = buildWeek(input)
      expect(week.weekStart).toBe(WEEK_MONDAY)
      expect(week).toMatchSnapshot()
    })
  }
})
