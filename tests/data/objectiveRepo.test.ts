import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/data/db'
import { addObjective, listObjectives, removeObjective, updateObjective } from '../../src/data/repositories/objectiveRepo'
import type { RaceObjectiveInput } from '../../src/types/objective'
import { resetDb } from '../helpers'

const TODAY = '2026-12-03'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const SEMI: RaceObjectiveInput = {
  kind: 'semi',
  date: '2027-04-11',
  name: 'Semi de Lyon',
  targetTimeSec: 6300,
  distanceKm: null,
  elevationM: null,
  hyroxDivision: null,
}

beforeEach(resetDb)

describe('objectiveRepo', () => {
  it('ajoute, modifie puis supprime logiquement un semi', async () => {
    const created = await addObjective(SEMI, TODAY)
    expect(created.id).toMatch(UUID)
    expect(created.deletedAt).toBeNull()
    expect(created.createdOn).toBe(TODAY)
    expect(await listObjectives()).toEqual([created])

    const updated = await updateObjective(created.id, { targetTimeSec: 6000 }, TODAY)
    expect(updated.targetTimeSec).toBe(6000)
    expect(updated.updatedAt >= created.updatedAt).toBe(true)

    await removeObjective(created.id)
    expect(await listObjectives()).toEqual([])
    const row = await db.objectives.get(created.id)
    expect(row?.deletedAt).not.toBeNull()
  })

  it('accepte une épreuve sans temps visé', async () => {
    const created = await addObjective({ ...SEMI, kind: '10km', targetTimeSec: null, name: '  ' }, TODAY)
    expect(created.targetTimeSec).toBeNull()
    expect(created.name).toBeNull()
  })

  it('accepte un trail avec distance et dénivelé, et un Hyrox avec sa catégorie', async () => {
    await addObjective({ ...SEMI, kind: 'trail', distanceKm: 42, elevationM: 2000 }, TODAY)
    await addObjective({ ...SEMI, kind: 'hyrox', date: '2027-02-20', hyroxDivision: 'open-hommes' }, TODAY)
    expect((await listObjectives()).map((o) => o.kind)).toEqual(['hyrox', 'trail'])
  })

  it.each<[string, RaceObjectiveInput, RegExp]>([
    ['date passée', { ...SEMI, date: '2026-11-30' }, /déjà passée/],
    ['temps visé négatif', { ...SEMI, targetTimeSec: -10 }, /Temps visé invalide/],
    ['trail sans distance', { ...SEMI, kind: 'trail' }, /distance du trail/],
    ['type inconnu', { ...SEMI, kind: 'triathlon' as never }, /type d’épreuve/],
    ['distance hors trail', { ...SEMI, distanceKm: 21 }, /que pour un trail/],
    ['catégorie hors Hyrox', { ...SEMI, hyroxDivision: 'pro-hommes' }, /que pour un Hyrox/],
  ])('refuse : %s', async (_label, input, message) => {
    await expect(addObjective(input, TODAY)).rejects.toThrow(message)
    expect(await db.objectives.count()).toBe(0)
  })

  it('refuse de déplacer une épreuve dans le passé, mais garde la date d’une épreuve passée', async () => {
    const created = await addObjective(SEMI, TODAY)
    await expect(updateObjective(created.id, { date: '2026-12-01' }, TODAY)).rejects.toThrow(/déjà passée/)
    // Après l'épreuve, on peut encore modifier le reste.
    const later = await updateObjective(created.id, { name: 'Semi de Lyon 2027' }, '2027-05-01')
    expect(later.name).toBe('Semi de Lyon 2027')
  })

  it('filtre les épreuves à partir d’une date', async () => {
    await addObjective(SEMI, TODAY)
    await addObjective({ ...SEMI, kind: '10km', date: '2027-01-15' }, TODAY)
    expect((await listObjectives('2027-02-01')).map((o) => o.kind)).toEqual(['semi'])
  })
})
