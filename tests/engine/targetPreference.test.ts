import { describe, expect, it } from 'vitest'
import { buildWeek } from '../../src/engine/week-builder/buildWeek'
import type { DayPlan } from '../../src/types/plan'
import { buildWeekInput } from '../helpers'

const exerciseIds = (days: DayPlan[]) => days.flatMap((d) => d.session?.exercises.map((e) => e.exerciseId) ?? [])
const withPreferred = (ids: string[], over: Parameters<typeof buildWeekInput>[0] = {}) => {
  const base = buildWeekInput(over)
  return buildWeek({ ...base, profile: { ...base.profile, preferredExerciseIds: ids } })
}

describe('exercices favorisés par un objectif chiffré', () => {
  it('un exercice qui a un objectif est retenu quand il fait partie des choix d’un bloc, avec sa raison', () => {
    const without = buildWeek(buildWeekInput({ matches: [] }))
    expect(exerciseIds(without.days)).not.toContain('hip-thrust')
    const week = withPreferred(['hip-thrust'], { matches: [] })
    expect(exerciseIds(week.days)).toContain('hip-thrust')
    const session = week.days.find((d) => d.session?.exercises.some((e) => e.exerciseId === 'hip-thrust'))!.session!
    expect(session.reasons).toContainEqual({ code: 'exercice-objectif', text: 'Exercice choisi pour ton objectif : Hip thrust.', source: 'objectif' })
  })

  it('n’est jamais imposé contre une blessure', () => {
    const week = withPreferred(['back-squat', 'front-squat'], { matches: [], context: { injuryZones: ['genou'] } })
    expect(exerciseIds(week.days)).not.toContain('back-squat')
    expect(exerciseIds(week.days)).not.toContain('front-squat')
  })

  it('ne change pas les mouvements imposés de l’intersaison ATP', () => {
    const base = buildWeekInput({ matches: [] })
    const atp = { ...base, profile: { ...base.profile, programWeek: 3 } }
    expect(buildWeek({ ...atp, profile: { ...atp.profile, preferredExerciseIds: ['hip-thrust', 'overhead-press'] } })).toEqual(buildWeek(atp))
  })

  it('sans objectif, la semaine est identique', () => {
    const base = buildWeekInput()
    expect(buildWeek({ ...base, profile: { ...base.profile, preferredExerciseIds: [] } })).toEqual(buildWeek(base))
  })
})
