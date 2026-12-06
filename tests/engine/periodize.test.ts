import { describe, expect, it } from 'vitest'
import { addDays } from '../../src/engine/dates'
import { phaseAt, pilotRace, raceFlags, raceRecovery, raceWeekPlan } from '../../src/engine/objectives/periodize'
import { RACE_PLANS } from '../../src/reference/objectives/phases'
import type { RaceLite } from '../../src/types/objective'

// Semi le dimanche 11 avril 2027 : semaine de l'épreuve = lundi 5 avril.
const SEMI: RaceLite = { kind: 'semi', date: '2027-04-11', name: null, targetTimeSec: 6300, distanceKm: null, createdOn: '2026-12-03' }
const RACE_MONDAY = '2027-04-05'
const weeksBefore = (n: number) => addDays(RACE_MONDAY, -7 * n)
const SATURDAY_MATCHES = (from: string, weeks: number) => Array.from({ length: weeks }, (_, i) => ({ date: addDays(from, 7 * i + 5), time: null }))

describe('phase de la semaine', () => {
  it('suit les durées du référentiel pour chaque épreuve', () => {
    for (const [category, plan] of Object.entries(RACE_PLANS)) {
      const phases = Array.from({ length: plan.horizonWeeks + 1 }, (_, n) => phaseAt(plan, n))
      expect(phases[0], category).toBe('epreuve')
      expect(phases.filter((p) => p === 'affutage'), category).toHaveLength(plan.weeks.affutage)
      expect(phases.filter((p) => p === 'specifique'), category).toHaveLength(plan.weeks.specifique)
      expect(phases.filter((p) => p === 'base'), category).toHaveLength(plan.weeks.base)
      expect(phases[plan.horizonWeeks], category).toBeNull()
    }
  })

  it('à 10 semaines du semi : phase base ; à 3 : spécifique ; à 1 : affûtage ; semaine du semi : épreuve', () => {
    expect(pilotRace(weeksBefore(10), [SEMI])?.phase).toBe('base')
    expect(pilotRace(weeksBefore(3), [SEMI])?.phase).toBe('specifique')
    expect(pilotRace(weeksBefore(1), [SEMI])?.phase).toBe('affutage')
    expect(pilotRace(RACE_MONDAY, [SEMI])?.phase).toBe('epreuve')
  })

  it('rien hors de l’horizon, ni après l’épreuve, ni sans épreuve', () => {
    expect(pilotRace(weeksBefore(12), [SEMI])).toBeNull()
    expect(pilotRace(addDays(RACE_MONDAY, 7), [SEMI])).toBeNull()
    expect(pilotRace(weeksBefore(3), [])).toBeNull()
  })

  it('pilote la plus proche quand deux épreuves se chevauchent, et le signale', () => {
    const tenK: RaceLite = { ...SEMI, kind: '10km', date: '2027-03-14' }
    const week = weeksBefore(6)
    expect(pilotRace(week, [SEMI, tenK])?.race).toBe(tenK)
    const flags = raceFlags(week, [SEMI, tenK], [])
    expect(flags.map((f) => f.code)).toContain('epreuves-chevauchement')
    expect(flags.every((f) => f.source === 'objectif')).toBe(true)
  })
})

describe('récupération après l’épreuve', () => {
  it('semi : 5 jours sans intensité, course légère à J+4', () => {
    const r = raceRecovery(addDays(RACE_MONDAY, 7), [SEMI])
    expect(r?.noIntenseUntil).toBe('2027-04-16')
    expect(r?.easyRunFrom).toBe('2027-04-15')
    expect(raceRecovery(addDays(RACE_MONDAY, 14), [SEMI])).toBeNull()
  })
})

describe('séances de course de la semaine', () => {
  it('semaine sans match en base : une qualité et une sortie longue ; avec match : des footings seulement', () => {
    const noMatch = raceWeekPlan(weeksBefore(10), [SEMI], [])!
    expect(noMatch.runs.map((r) => r.type)).toEqual(['seuil', 'sortie-longue'])
    const matches = SATURDAY_MATCHES(weeksBefore(11), 12)
    expect(raceWeekPlan(weeksBefore(10), [SEMI], matches)!.runs.map((r) => r.type)).toEqual(['footing'])
    // Phase spécifique avec match : footings seulement, volume facile toujours plafonné à +10 %.
    const specific = raceWeekPlan(weeksBefore(3), [SEMI], matches)!
    expect(specific.runs.every((r) => r.type === 'footing')).toBe(true)
    expect(specific.runs.reduce((s, r) => s + r.durationMin, 0)).toBeLessThanOrEqual(44)
  })

  it('affûtage : même nombre de séances, volume ×0,6 puis ×0,4 la semaine de l’épreuve', () => {
    expect(raceWeekPlan(weeksBefore(1), [SEMI], [])!.volumeFactor).toBe(0.6)
    const raceWeek = raceWeekPlan(RACE_MONDAY, [SEMI], [])!
    expect(raceWeek.volumeFactor).toBe(0.4)
    expect(raceWeek.runs.some((r) => r.type === 'sortie-longue')).toBe(false)
  })

  it('course facile : +10 % au plus sur le plus gros des 4 semaines précédentes ; sortie longue : +10 % au plus sur la plus longue récente', () => {
    const matches = SATURDAY_MATCHES(weeksBefore(11), 12).filter((_, i) => i % 3 !== 2)
    const easy: number[] = []
    const long: number[] = []
    for (let n = 11; n >= 2; n--) {
      const plan = raceWeekPlan(weeksBefore(n), [SEMI], matches)!
      const easyMin = plan.runs.filter((r) => !r.quality).reduce((s, r) => s + r.durationMin, 0)
      const longMin = plan.runs.find((r) => r.type === 'sortie-longue')?.durationMin ?? 0
      for (const r of plan.runs) expect(Number.isInteger(r.durationMin), `semaine -${n}`).toBe(true)
      if (easy.length > 0) expect(easyMin, `semaine -${n}`).toBeLessThanOrEqual(Math.round(Math.max(...easy.slice(-4)) * 1.1))
      const recent = long.slice(-4).filter((m) => m > 0)
      if (recent.length > 0 && longMin > 0) expect(longMin, `semaine -${n}`).toBeLessThanOrEqual(Math.round(Math.max(...recent) * 1.1))
      // Pas de sortie longue ridicule : 20 min au moins quand elle existe.
      if (longMin > 0) expect(longMin).toBeGreaterThanOrEqual(20)
      easy.push(easyMin)
      long.push(longMin)
    }
  })

  it('une épreuve saisie tard repart du début de la progression (sortie longue de départ)', () => {
    const late = { ...SEMI, createdOn: weeksBefore(4) }
    const early = { ...SEMI, createdOn: '2026-12-03' }
    const longOf = (race: RaceLite) => raceWeekPlan(weeksBefore(4), [race], [])!.runs.find((r) => r.type === 'sortie-longue')!.durationMin
    expect(longOf(late)).toBe(60)
    expect(longOf(early)).toBeGreaterThan(60)
  })

  it('marathon en saison : au plus 3 courses, 240 min par semaine et une sortie longue de 150 min', () => {
    const marathon: RaceLite = { ...SEMI, kind: 'marathon', createdOn: '2026-10-01' }
    for (let n = 15; n >= 3; n--) {
      const plan = raceWeekPlan(weeksBefore(n), [marathon], [])!
      expect(plan.runs.length).toBeLessThanOrEqual(3)
      expect(plan.runs.reduce((s, r) => s + r.durationMin, 0)).toBeLessThanOrEqual(240)
      for (const r of plan.runs) if (r.type === 'sortie-longue') expect(r.durationMin).toBeLessThanOrEqual(150)
    }
    expect(raceFlags(weeksBefore(5), [marathon], []).map((f) => f.code)).toContain('epreuve-longue-saison')
  })
})

describe('signalements', () => {
  it('épreuve et match à moins de 72 h', () => {
    const flags = raceFlags(RACE_MONDAY, [SEMI], [{ date: '2027-04-10', time: '15:00' }])
    expect(flags.map((f) => f.code)).toContain('epreuve-match-rapproches')
    expect(raceFlags(RACE_MONDAY, [SEMI], [{ date: '2027-04-17', time: '15:00' }]).map((f) => f.code)).not.toContain('epreuve-match-rapproches')
  })
})
