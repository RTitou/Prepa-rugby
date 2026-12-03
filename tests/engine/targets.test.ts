import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/data/db'
import { newSyncFields, todayLocal } from '../../src/data/ids'
import { addRecord } from '../../src/data/repositories/recordsRepo'
import { addManualResult, addTarget } from '../../src/data/repositories/targetRepo'
import { estimateOneRepMax } from '../../src/engine/progression/oneRepMax'
import { currentBest, type BestInput } from '../../src/engine/targets/currentBest'
import { targetProgress } from '../../src/engine/targets/progress'
import { suggestTarget, type SuggestInput } from '../../src/engine/targets/suggestTarget'
import type { PerformanceRecord } from '../../src/types/records'
import type { PerformanceTarget } from '../../src/types/target'
import { resetDb, seedProfile } from '../helpers'

const TODAY = '2026-12-03'

function record(r: Partial<PerformanceRecord> & Pick<PerformanceRecord, 'test' | 'value' | 'unit'>): PerformanceRecord {
  return { id: `r-${r.test}-${r.value}`, updatedAt: TODAY, deletedAt: null, reps: null, date: '2026-11-20', ...r }
}

const base = (over: Partial<BestInput>): BestInput => ({
  subject: { kind: 'exercise', exerciseId: 'back-squat' },
  records: [],
  logs: [],
  manualResults: [],
  bodyweightKg: 82,
  today: TODAY,
  ...over,
})

describe('meilleur niveau actuel', () => {
  it('prend le maximum entre records, séries saisies en séance et résultats manuels', () => {
    const records = [record({ test: 'squat', value: 110, unit: 'kg', reps: 5, variant: 'back-squat' })]
    const logs = [{ date: '2026-11-25', sets: [{ exerciseId: 'back-squat', setIndex: 1, loadKg: 120, reps: 3, rpe: 8, done: true }] }]
    const manual = [{ date: '2026-11-28', loadKg: 115, reps: 2 }]
    expect(currentBest(base({ records }))!.value).toBeCloseTo(estimateOneRepMax(110, 5))
    expect(currentBest(base({ records, logs }))!.value).toBeCloseTo(estimateOneRepMax(120, 3))
    expect(currentBest(base({ records, logs, manualResults: manual }))!).toEqual({ value: estimateOneRepMax(120, 3), date: '2026-11-25' })
  })

  it('ignore les séries de plus de 10 répétitions, les résultats trop anciens et un front squat pour le squat arrière', () => {
    const logs = [{ date: '2026-11-25', sets: [{ exerciseId: 'back-squat', setIndex: 1, loadKg: 80, reps: 15, rpe: 8, done: true }] }]
    const old = [record({ test: 'squat', value: 150, unit: 'kg', reps: 1, date: '2026-01-01', variant: 'back-squat' })]
    const front = [record({ test: 'squat', value: 150, unit: 'kg', reps: 1, variant: 'front-squat' })]
    expect(currentBest(base({ logs, records: [...old, ...front] }))).toBeNull()
  })

  it('traction lestée : 1RM sur poids de corps + lest', () => {
    const logs = [{ date: '2026-11-25', sets: [{ exerciseId: 'pull-up-weighted', setIndex: 1, loadKg: 20, reps: 1, rpe: 9, done: true }] }]
    expect(currentBest(base({ subject: { kind: 'exercise', exerciseId: 'pull-up-weighted' }, logs }))!.value).toBe(102)
  })

  it('temps : le plus court ; distance : la plus longue', () => {
    const records = [record({ test: 'sprint-10m', value: 1.85, unit: 's' }), record({ test: 'sprint-10m', value: 1.8, unit: 's' })]
    expect(currentBest(base({ subject: { kind: 'test', test: 'sprint-10m' }, records }))!.value).toBe(1.8)
    const jumps = [record({ test: 'broad-jump', value: 240, unit: 'cm' }), record({ test: 'broad-jump', value: 252, unit: 'cm' })]
    expect(currentBest(base({ subject: { kind: 'test', test: 'broad-jump' }, records: jumps }))!.value).toBe(252)
  })
})

const suggest = (over: Partial<SuggestInput>): SuggestInput => ({
  subject: { kind: 'exercise', exerciseId: 'hip-thrust' },
  best: { value: 120, date: '2026-11-25' },
  experience: '6-24-mois',
  offseason: false,
  player: { sex: 'homme', line: 'arrieres', level: 'federale' },
  bodyweightKg: 82,
  injuryZones: [],
  today: TODAY,
  ...over,
})

describe('objectif proposé', () => {
  it('dépend de l’ancienneté, s’arrondit à 2,5 kg et échoit dans 12 semaines', () => {
    const mid = suggestTarget(suggest({}))
    const beginner = suggestTarget(suggest({ experience: 'moins-6-mois' }))
    const advanced = suggestTarget(suggest({ experience: 'plus-24-mois' }))
    if (mid.kind !== 'proposition' || beginner.kind !== 'proposition' || advanced.kind !== 'proposition') throw new Error('proposition attendue')
    expect(mid.targetValue).toBe(132.5)
    expect(beginner.targetValue).toBeGreaterThan(mid.targetValue)
    expect(advanced.targetValue).toBeLessThan(mid.targetValue)
    expect(mid.dueDate).toBe('2027-02-25')
    expect(mid.reason).toContain('+10 % en 12 semaines')
    expect(mid.sourceIds).toContain('locke-latham-2002')
  })

  it('ne dépasse pas le repère du niveau du dessus quand il existe ; au-delà, le taux seul s’applique', () => {
    // Avant fédéral de 82 kg : repère « nationale » = 1,4 × poids de corps ≈ 114,8 kg.
    const player = { sex: 'homme' as const, line: 'avants' as const, level: 'federale' as const }
    const below = suggestTarget(suggest({ subject: { kind: 'exercise', exerciseId: 'back-squat' }, experience: 'moins-6-mois', best: { value: 110, date: '2026-11-25' }, player }))
    if (below.kind !== 'proposition') throw new Error('proposition attendue')
    expect(below.targetValue).toBe(115)
    expect(below.reason).toContain('Plafonné au repère Nationale')
    const above = suggestTarget(suggest({ subject: { kind: 'exercise', exerciseId: 'back-squat' }, experience: 'moins-6-mois', best: { value: 170, date: '2026-11-25' }, player }))
    if (above.kind !== 'proposition') throw new Error('proposition attendue')
    expect(above.targetValue).toBe(195)
    expect(above.reason).not.toContain('Plafonné')
  })

  it('temps : objectif plus court ; débutant : marge ×1,5', () => {
    const s = suggestTarget(suggest({ subject: { kind: 'test', test: 'bronco' }, best: { value: 300, date: '2026-11-20' } }))
    const b = suggestTarget(suggest({ subject: { kind: 'test', test: 'bronco' }, best: { value: 300, date: '2026-11-20' }, experience: 'moins-6-mois' }))
    if (s.kind !== 'proposition' || b.kind !== 'proposition') throw new Error('proposition attendue')
    expect(s.targetValue).toBe(291)
    expect(b.targetValue).toBeLessThan(s.targetValue)
  })

  it('rien sans donnée, rien sur une zone blessée', () => {
    expect(suggestTarget(suggest({ best: null })).kind).toBe('aucune')
    const injured = suggestTarget(suggest({ injuryZones: ['genou'], subject: { kind: 'exercise', exerciseId: 'back-squat' } }))
    expect(injured.kind).toBe('aucune')
    if (injured.kind === 'aucune') expect(injured.reason).toContain('médecin')
  })
})

const target = (over: Partial<PerformanceTarget>): PerformanceTarget => ({
  ...newSyncFields(),
  subject: { kind: 'exercise', exerciseId: 'back-squat' },
  targetValue: 140,
  unit: 'kg',
  startValue: 120,
  startDate: '2026-11-01',
  dueDate: '2027-03-01',
  origin: 'joueur',
  achievedAt: null,
  manualResults: [],
  ...over,
})

describe('progression', () => {
  it('charge : pourcentage depuis le départ et écart restant', () => {
    const p = targetProgress(target({}), { value: 128, date: TODAY }, TODAY)
    expect(p).toMatchObject({ state: 'en-cours', percent: 40, remaining: 12, daysLeft: 88 })
  })

  it('temps : plus bas = mieux', () => {
    const t = target({ subject: { kind: 'test', test: 'sprint-10m' }, unit: 's', startValue: 1.85, targetValue: 1.75 })
    const p = targetProgress(t, { value: 1.8, date: TODAY }, TODAY)
    expect(p.percent).toBe(50)
    expect(p.remaining).toBeCloseTo(0.05)
    expect(targetProgress(t, { value: 1.74, date: TODAY }, TODAY).state).toBe('atteint')
  })

  it('échéance passée sans atteindre : « échu » ; zone blessée : « en pause »', () => {
    expect(targetProgress(target({}), { value: 128, date: TODAY }, '2027-03-02').state).toBe('echu')
    expect(targetProgress(target({}), { value: 128, date: TODAY }, TODAY, ['genou']).state).toBe('en-pause')
  })
})

describe('objectif atteint automatiquement', () => {
  beforeEach(async () => {
    await resetDb()
    await seedProfile()
  })

  it('un record qui atteint la valeur marque l’objectif atteint, une seule fois', async () => {
    const t = await addTarget({ subject: { kind: 'test', test: 'sprint-10m' }, targetValue: 1.75, unit: 's', startValue: 1.85, dueDate: '2027-03-01', origin: 'propose' }, '2026-01-01')
    await addRecord({ test: 'sprint-10m', value: 1.8, unit: 's', reps: null, date: todayLocal() })
    expect((await db.targets.get(t.id))!.achievedAt).toBeNull()
    await addRecord({ test: 'sprint-10m', value: 1.74, unit: 's', reps: null, date: todayLocal() })
    const first = (await db.targets.get(t.id))!.achievedAt
    expect(first).not.toBeNull()
    await addRecord({ test: 'sprint-10m', value: 1.7, unit: 's', reps: null, date: todayLocal() })
    expect((await db.targets.get(t.id))!.achievedAt).toBe(first)
  })

  it('un résultat manuel qui atteint la valeur marque l’objectif atteint', async () => {
    const t = await addTarget({ subject: { kind: 'exercise', exerciseId: 'hip-thrust' }, targetValue: 140, unit: 'kg', startValue: 120, dueDate: '2027-03-01', origin: 'joueur' }, '2026-01-01')
    const updated = await addManualResult(t.id, { date: todayLocal(), loadKg: 130, reps: 3 })
    expect(updated.achievedAt).not.toBeNull()
  })
})
