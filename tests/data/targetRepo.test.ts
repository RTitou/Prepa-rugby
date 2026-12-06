import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/data/db'
import {
  addManualResult,
  addTarget,
  listActiveTargets,
  listTargets,
  markAchieved,
  removeTarget,
  updateTarget,
} from '../../src/data/repositories/targetRepo'
import { estimateOneRepMax } from '../../src/engine/progression/oneRepMax'
import { resetDb } from '../helpers'

const TODAY = '2026-12-03'
const SQUAT = {
  subject: { kind: 'exercise' as const, exerciseId: 'back-squat' },
  targetValue: 140,
  unit: 'kg' as const,
  startValue: estimateOneRepMax(110, 5),
  dueDate: '2027-03-01',
  origin: 'joueur' as const,
}

beforeEach(resetDb)

describe('targetRepo', () => {
  it('ajoute un objectif de 140 kg au squat arrière, le marque atteint et le garde en historique', async () => {
    const created = await addTarget(SQUAT, TODAY)
    expect(created.startDate).toBe(TODAY)
    expect(created.achievedAt).toBeNull()
    expect(created.manualResults).toEqual([])
    // La valeur de départ d'une charge est un 1RM estimé.
    expect(created.startValue).toBeCloseTo(estimateOneRepMax(110, 5), 5)

    const done = await markAchieved(created.id, '2027-02-10T18:00:00.000Z')
    expect(done.achievedAt).toBe('2027-02-10T18:00:00.000Z')
    // Une seule fois : un second appel ne change pas la date.
    expect((await markAchieved(created.id)).achievedAt).toBe('2027-02-10T18:00:00.000Z')
    expect(await listTargets()).toHaveLength(1)
    expect(await listActiveTargets()).toHaveLength(0)
  })

  it('accepte un objectif de temps sur le sprint 10 m, en secondes', async () => {
    const created = await addTarget(
      { subject: { kind: 'test', test: 'sprint-10m' }, targetValue: 1.75, unit: 's', startValue: 1.8, dueDate: '2027-03-01', origin: 'propose' },
      TODAY,
    )
    expect(created.unit).toBe('s')
  })

  it('modifie la valeur visée et l’échéance, puis ajoute un résultat manuel', async () => {
    const created = await addTarget(SQUAT, TODAY)
    const updated = await updateTarget(created.id, { targetValue: 145, dueDate: '2027-04-01' })
    expect(updated.targetValue).toBe(145)
    const withResult = await addManualResult(created.id, { date: '2026-12-10', loadKg: 120, reps: 3 })
    expect(withResult.manualResults).toEqual([{ date: '2026-12-10', loadKg: 120, reps: 3 }])
  })

  it('refuse un second objectif en cours sur le même exercice, mais l’accepte une fois le premier atteint', async () => {
    const first = await addTarget(SQUAT, TODAY)
    await expect(addTarget({ ...SQUAT, targetValue: 150 }, TODAY)).rejects.toThrow(/déjà un objectif en cours/)
    await markAchieved(first.id)
    await expect(addTarget({ ...SQUAT, targetValue: 150 }, TODAY)).resolves.toBeDefined()
  })

  it.each<[string, Parameters<typeof addTarget>[0], RegExp]>([
    ['exercice non éligible (mobilité)', { ...SQUAT, subject: { kind: 'exercise', exerciseId: 'hip-mobility' } }, /ne permet pas/],
    ['exercice inconnu', { ...SQUAT, subject: { kind: 'exercise', exerciseId: 'inconnu' } }, /ne permet pas/],
    ['poids de corps', { ...SQUAT, subject: { kind: 'test', test: 'poids' } }, /ne permet pas/],
    ['valeur nulle', { ...SQUAT, targetValue: 0 }, /Valeur visée invalide/],
    ['mauvaise unité', { ...SQUAT, subject: { kind: 'test', test: 'sprint-10m' } }, /en s/],
    ['échéance avant le début', { ...SQUAT, dueDate: '2026-11-01' }, /après le début/],
  ])('refuse : %s', async (_label, input, message) => {
    await expect(addTarget(input, TODAY)).rejects.toThrow(message)
    expect(await db.targets.count()).toBe(0)
  })

  it('refuse un résultat manuel invalide ou sur un test', async () => {
    const squat = await addTarget(SQUAT, TODAY)
    await expect(addManualResult(squat.id, { date: '2026-12-10', loadKg: 0, reps: 3 })).rejects.toThrow(/Charge invalide/)
    const sprint = await addTarget(
      { subject: { kind: 'test', test: 'sprint-10m' }, targetValue: 1.75, unit: 's', startValue: null, dueDate: '2027-03-01', origin: 'joueur' },
      TODAY,
    )
    await expect(addManualResult(sprint.id, { date: '2026-12-10', loadKg: 10, reps: 1 })).rejects.toThrow(/dans Records/)
  })

  it('supprime logiquement', async () => {
    const created = await addTarget(SQUAT, TODAY)
    await removeTarget(created.id)
    expect(await listTargets()).toEqual([])
    expect((await db.targets.get(created.id))?.deletedAt).not.toBeNull()
  })
})
