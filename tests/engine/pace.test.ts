import { describe, expect, it } from 'vitest'
import { formatPace, formatRaceTime, riegel, trainingPaces } from '../../src/engine/objectives/pace'
import type { RaceLite } from '../../src/types/objective'

const SEMI: RaceLite = { kind: 'semi', date: '2027-04-11', name: null, targetTimeSec: 6300, distanceKm: null, createdOn: '2026-12-03' }

describe('allures cibles', () => {
  it('semi visé en 1 h 45 : 4:59 min/km à l’allure de l’épreuve', () => {
    const p = trainingPaces(SEMI)!
    expect(formatPace(p.race)).toBe('4:59')
    expect(p.indicative).toBe(false)
  })

  it('ordonne les allures : fractionné < seuil < épreuve semi < footing', () => {
    const p = trainingPaces(SEMI)!
    expect(p.interval).toBeLessThan(p.threshold[0])
    expect(p.threshold[0]).toBeLessThan(p.threshold[1])
    expect(p.threshold[1]).toBeCloseTo(p.race, 5)
    expect(p.easy[0]).toBeGreaterThan(p.race)
    expect(p.easy[1] - p.easy[0]).toBe(30)
  })

  it('sans temps visé, trail ou Hyrox : aucune allure', () => {
    expect(trainingPaces({ ...SEMI, targetTimeSec: null })).toBeNull()
    expect(trainingPaces({ ...SEMI, kind: 'trail', distanceKm: 25 })).toBeNull()
    expect(trainingPaces({ ...SEMI, kind: 'hyrox' })).toBeNull()
  })

  it('marathon : allure indicative', () => {
    expect(trainingPaces({ ...SEMI, kind: 'marathon', targetTimeSec: 4 * 3600 })?.indicative).toBe(true)
  })

  it('Riegel et formats', () => {
    expect(riegel(3000, 10, 10)).toBe(3000)
    expect(riegel(3000, 10, 21.0975)).toBeGreaterThan(3000 * 2.1)
    expect(formatRaceTime(6300)).toBe('1 h 45')
    expect(formatRaceTime(2880)).toBe('48 min')
  })
})
