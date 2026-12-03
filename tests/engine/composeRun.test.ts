import { describe, expect, it } from 'vitest'
import { applyInjuries } from '../../src/engine/injuries/applyInjuries'
import { composeRace, composeRun } from '../../src/engine/objectives/composeRun'
import { pilotRace, type PlannedRun } from '../../src/engine/objectives/periodize'
import { composeSession } from '../../src/engine/week-builder/composeSession'
import { getExercise } from '../../src/reference/exercises/library'
import type { RaceLite } from '../../src/types/objective'

const SEMI: RaceLite = { kind: 'semi', date: '2027-04-11', name: 'Semi de Lyon', targetTimeSec: 6300, distanceKm: null, createdOn: '2026-12-03' }
const SPECIFIC_WEEK = '2027-03-15'
const pilot = pilotRace(SPECIFIC_WEEK, [SEMI])!
const run = (type: PlannedRun['type'], durationMin: number, quality: boolean): PlannedRun => ({ type, durationMin, quality })

describe('séances de course', () => {
  it('a une durée, un RPE, un exercice de la bibliothèque et une raison de source « objectif »', () => {
    for (const r of [run('footing', 40, false), run('sortie-longue', 80, false), run('allure', 50, true), run('seuil', 45, true)]) {
      const s = composeRun({ date: '2027-03-17', run: r, pilot, rotation: 11, baseDeload: false })
      expect(s.kind).toBe('course')
      expect(s.durationMin).toBe(r.durationMin)
      expect(s.maxRpe).not.toBeNull()
      for (const e of s.exercises) expect(getExercise(e.exerciseId), e.exerciseId).toBeDefined()
      expect(s.reasons.some((x) => x.source === 'objectif' && x.code === 'objectif-specifique')).toBe(true)
      expect(s.id).toMatch(/^s-2027-03-17-(course-facile|course-longue|course-qualite)$/)
    }
  })

  it('affiche l’allure de l’épreuve (4:59 min/km pour 1 h 45 au semi), et le RPE sans temps visé', () => {
    const withTime = composeRun({ date: '2027-03-17', run: run('allure', 50, true), pilot, rotation: 11, baseDeload: false })
    expect(withTime.exercises[0]!.note).toContain('4:59 min/km')
    const noTime = composeRun({
      date: '2027-03-17',
      run: run('allure', 50, true),
      pilot: { ...pilot, race: { ...SEMI, targetTimeSec: null } },
      rotation: 11,
      baseDeload: false,
    })
    expect(noTime.exercises[0]!.note).toContain('Sans temps visé : effort RPE 6-7')
    expect(noTime.exercises[0]!.note).not.toContain('min/km')
  })

  it('sous alerte de charge, une séance intense devient un footing', () => {
    const s = composeRun({ date: '2027-03-17', run: run('fractionne', 45, true), pilot, rotation: 11, baseDeload: false, context: { lightConditioning: true, maxTargetRpe: 7 } })
    expect(s.slot).toBe('course-facile')
    expect(s.maxRpe).toBeLessThanOrEqual(7)
    expect(s.reasons.map((r) => r.code)).toContain('course-allegee')
  })

  it('Hyrox : tours de 1 km et deux ateliers qui tournent d’une semaine à l’autre', () => {
    const hyrox = pilotRace(SPECIFIC_WEEK, [{ ...SEMI, kind: 'hyrox', name: null, date: '2027-03-28' }])!
    const a = composeRun({ date: '2027-03-17', run: run('hyrox-enchainement', 50, true), pilot: hyrox, rotation: 11, baseDeload: false })
    const b = composeRun({ date: '2027-03-24', run: run('hyrox-enchainement', 50, true), pilot: hyrox, rotation: 12, baseDeload: false })
    expect(a.slot).toBe('hyrox')
    expect(a.exercises[0]!.exerciseId).toBe('hyrox-run')
    expect(a.exercises).toHaveLength(3)
    expect(a.exercises.slice(1).map((e) => e.exerciseId)).not.toEqual(b.exercises.slice(1).map((e) => e.exerciseId))
  })

  it('blessure au genou : la course est remplacée par un cardio sans impact de même durée', () => {
    const s = composeRun({ date: '2027-03-17', run: run('sortie-longue', 80, false), pilot, rotation: 11, baseDeload: false })
    const adapted = applyInjuries(s, ['genou'], '6-24-mois')
    const main = adapted.exercises[0]!
    expect(main.replaces?.exerciseId).toBe('run-long')
    expect(getExercise(main.exerciseId)?.impact).toBe('faible')
    expect(getExercise(main.exerciseId)?.zones).not.toContain('genou')
    expect(main.prescription).toMatchObject({ sets: 1, reps: 80, unit: 'min' })
  })

  it('l’épreuve : durée du temps visé, RPE 9, raison du jour', () => {
    const race = composeRace({ date: SEMI.date, race: SEMI, category: 'semi' })
    expect(race.slot).toBe('epreuve')
    expect(race.durationMin).toBe(105)
    expect(race.maxRpe).toBe(9)
    expect(race.title).toBe('Semi de Lyon')
    expect(composeRace({ date: SEMI.date, race: { ...SEMI, targetTimeSec: null }, category: 'semi' }).durationMin).toBe(120)
  })

  it('composeSession refuse un gabarit de course (il dépend de l’épreuve pilote)', () => {
    expect(() =>
      composeSession({ date: '2027-03-17', slot: 'course-facile', index: 0, profile: { position: 9, sex: 'homme', liftingExperience: '6-24-mois' }, rotation: 11, deload: false, includeSpeed: false }),
    ).toThrow(/composeRun/)
  })
})
