import { describe, expect, it } from 'vitest'
import { getExercise } from '../../src/reference/exercises/library'
import { getSource } from '../../src/reference/sources'
import {
  ELIGIBLE_EXERCISES,
  ELIGIBLE_TESTS,
  EXERCISE_RECORD_TEST,
  STRENGTH_GAIN_12_WEEKS,
  TARGET_SOURCE_IDS,
  TEST_MARGIN_12_WEEKS,
} from '../../src/reference/targets/eligible'
import { ALL_RECORD_TESTS } from '../../src/types/records'

describe('exercices et tests éligibles aux objectifs chiffrés', () => {
  it('propose des exercices du bas et du haut du corps, tous existants et chargés', () => {
    expect(ELIGIBLE_EXERCISES.filter((e) => e.group === 'bas').length).toBeGreaterThanOrEqual(5)
    expect(ELIGIBLE_EXERCISES.filter((e) => e.group === 'haut').length).toBeGreaterThanOrEqual(5)
    for (const e of ELIGIBLE_EXERCISES) {
      const exercise = getExercise(e.exerciseId)
      expect(exercise, e.exerciseId).toBeDefined()
      expect(['force-bas', 'force-haut', 'puissance']).toContain(exercise!.category)
    }
    expect(new Set(ELIGIBLE_EXERCISES.map((e) => e.exerciseId)).size).toBe(ELIGIBLE_EXERCISES.length)
  })

  it('chaque test éligible existe et a une marge ; les correspondances exercice → test existent', () => {
    for (const t of ELIGIBLE_TESTS) {
      expect(ALL_RECORD_TESTS.some((d) => d.test === t), t).toBe(true)
      expect(TEST_MARGIN_12_WEEKS[t], t).toBeDefined()
    }
    for (const [id, test] of Object.entries(EXERCISE_RECORD_TEST)) {
      expect(getExercise(id), id).toBeDefined()
      expect(ALL_RECORD_TESTS.some((d) => d.test === test)).toBe(true)
    }
  })

  it('les gains diminuent avec l’ancienneté et les sources existent', () => {
    for (const rates of Object.values(STRENGTH_GAIN_12_WEEKS)) {
      expect(rates['moins-6-mois']).toBeGreaterThan(rates['6-24-mois'])
      expect(rates['6-24-mois']).toBeGreaterThan(rates['plus-24-mois'])
    }
    for (const id of TARGET_SOURCE_IDS) expect(getSource(id), id).toBeDefined()
  })
})
