import { describe, expect, it } from 'vitest'
import { getExercise } from '../../src/reference/exercises/library'
import {
  RACE_PLANS,
  RUN_SESSIONS_PER_WEEK,
  TRAIL_LONG_FROM_KM,
  raceCategory,
  type RaceCategory,
} from '../../src/reference/objectives/phases'
import { LONG_RUN_MIN, QUALITY_BY_PHASE, RACE_PACE_RPE, RUN_SESSIONS } from '../../src/reference/objectives/runSessions'
import { getSource } from '../../src/reference/sources'

const CATEGORIES = Object.keys(RACE_PLANS) as RaceCategory[]

describe('référentiel des épreuves', () => {
  it('couvre les six familles d’épreuve, le trail étant court ou long selon la distance', () => {
    expect(CATEGORIES.sort()).toEqual(['10km', 'hyrox', 'marathon', 'semi', 'trail-court', 'trail-long'])
    expect(raceCategory('trail', TRAIL_LONG_FROM_KM)).toBe('trail-court')
    expect(raceCategory('trail', TRAIL_LONG_FROM_KM + 1)).toBe('trail-long')
    expect(raceCategory('semi', null)).toBe('semi')
  })

  it.each(CATEGORIES)('%s : phases qui somment l’horizon, minimum ≤ horizon, affûtage cohérent', (category) => {
    const plan = RACE_PLANS[category]
    const { base, specifique, affutage, epreuve } = plan.weeks
    expect(base + specifique + affutage + epreuve).toBe(plan.horizonWeeks)
    expect(plan.minWeeks).toBeLessThanOrEqual(plan.horizonWeeks)
    expect(plan.minWeeks).toBeGreaterThanOrEqual(affutage + epreuve)
    // Une valeur de volume par semaine d'affûtage plus la semaine de l'épreuve, de 41 à 60 % de baisse à la fin.
    expect(plan.taperVolume).toHaveLength(affutage + epreuve)
    expect(plan.taperVolume.at(-1)).toBeGreaterThanOrEqual(0.4)
    expect(plan.taperVolume.at(-1)).toBeLessThanOrEqual(0.59)
    expect(plan.easyRunFromDay).toBeLessThanOrEqual(plan.noIntenseDaysAfter)
    for (const id of plan.sourceIds) expect(getSource(id), `${category} : ${id}`).toBeDefined()
  })

  it('les épreuves longues ont 3 semaines d’affûtage, les autres 2', () => {
    for (const category of CATEGORIES) {
      const { affutage, epreuve } = RACE_PLANS[category].weeks
      expect(affutage + epreuve, category).toBe(category === 'marathon' || category === 'trail-long' ? 3 : 2)
    }
  })

  it('a plus de séances de course sans match qu’avec, et jamais plus de 3', () => {
    for (const phase of ['base', 'specifique', 'affutage', 'epreuve'] as const) {
      expect(RUN_SESSIONS_PER_WEEK.sansMatch[phase]).toBeGreaterThanOrEqual(RUN_SESSIONS_PER_WEEK.avecMatch[phase])
      expect(RUN_SESSIONS_PER_WEEK.sansMatch[phase]).toBeLessThanOrEqual(3)
    }
  })

  it('chaque séance type a un exercice existant, un RPE valide et des sources connues', () => {
    for (const def of Object.values(RUN_SESSIONS)) {
      const exercise = getExercise(def.exerciseId)
      expect(exercise, def.type).toBeDefined()
      expect(['course', 'conditionnement']).toContain(exercise!.category)
      expect(def.rpe[0]).toBeLessThanOrEqual(def.rpe[1])
      expect(def.rpe[1]).toBeLessThanOrEqual(10)
      expect(def.durationMin).toBeGreaterThan(0)
      for (const id of def.sourceIds) expect(getSource(id), `${def.type} : ${id}`).toBeDefined()
    }
    // Course facile au RPE 3-4, qualité au-dessus.
    for (const def of Object.values(RUN_SESSIONS)) expect(def.quality ? def.rpe[0] >= 6 : def.rpe[1] <= 4, def.type).toBe(true)
  })

  it('propose une séance de qualité par phase et par épreuve, sans allure calculée pour le trail', () => {
    for (const category of CATEGORIES) {
      for (const [phase, list] of Object.entries(QUALITY_BY_PHASE[category])) {
        expect(list.length, `${category} ${phase}`).toBeGreaterThan(0)
        for (const type of list) expect(RUN_SESSIONS[type].quality, `${category} ${phase} ${type}`).toBe(true)
        if (category.startsWith('trail')) expect(list, `${category} ${phase}`).not.toContain('allure')
      }
      expect(LONG_RUN_MIN[category].start).toBeLessThanOrEqual(LONG_RUN_MIN[category].max)
      expect(RACE_PACE_RPE[category][0]).toBeLessThanOrEqual(RACE_PACE_RPE[category][1])
    }
  })

  it('cite des sources présentes dans sources.ts pour la veille des épreuves', () => {
    for (const id of ['veille-objectifs-paralleles', 'bosquet-2007', 'seiler-2010', 'frandsen-2025', 'hyrox-format', 'robineau-2016']) {
      expect(getSource(id), id).toBeDefined()
    }
  })
})
