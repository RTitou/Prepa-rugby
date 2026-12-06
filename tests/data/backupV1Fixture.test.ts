import { beforeEach, describe, expect, it } from 'vitest'
import { LAST_BACKUP_KEY } from '../../src/data/backup/backupReminder'
import { importBackupText } from '../../src/data/backup/importData'
import { db } from '../../src/data/db'
import { resetDb } from '../helpers'

/*
 * Filet de sécurité du chantier « objectifs parallèles » (phase 1) : un fichier de sauvegarde au schéma 1, figé ici en dur,
 * tel qu'une version de l'appli au schéma 1 l'exporte. Il doit rester importable quand le schéma évoluera : ne pas le régénérer
 * depuis le code courant, sinon il ne testerait plus un vrai fichier ancien.
 */

const SYNC = (id: string) => ({ id, updatedAt: '2026-10-05T08:00:00.000Z', deletedAt: null })

const V1_TABLES = {
  profile: [
    {
      ...SYNC('p-1'),
      age: 27,
      sex: 'homme',
      position: 9,
      heightCm: 178,
      weightKg: 82,
      level: 'federale',
      liftingExperience: '6-24-mois',
      trainingPhase: { kind: 'saison' },
      goals: { primary: 'endurance', secondary: null },
    },
  ],
  clubDays: [{ ...SYNC('c-1'), weekday: 2, intensity: 'lourd', durationMin: 90 }],
  matches: [{ ...SYNC('m-1'), date: '2026-10-10', time: '15:00' }],
  records: [{ ...SYNC('r-1'), test: 'squat', value: 140, unit: 'kg', reps: 3, date: '2026-09-20', variant: 'back-squat' }],
  wellness: [
    {
      ...SYNC('w-1'),
      kind: 'matin',
      date: '2026-10-05',
      scores: { fatigue: 3, sommeil: 4, douleurs: 5, stress: 4, humeur: 4 },
      painZone: null,
    },
  ],
  sessionLogs: [
    {
      ...SYNC('l-1'),
      sessionId: 's-2026-10-05-haut',
      date: '2026-10-05',
      weekStart: '2026-10-05',
      title: 'Haut du corps',
      status: 'terminee',
      warmupDone: true,
      sets: [{ exerciseId: 'bench-press', setIndex: 1, loadKg: 90, reps: 5, rpe: 8, done: true }],
      sessionRpe: 7,
      durationMin: 60,
      finishedAt: '2026-10-05T19:00:00.000Z',
    },
  ],
  plans: [
    {
      ...SYNC('pl-1'),
      weekStart: '2026-10-05',
      inputHash: 'abc123',
      isDeload: false,
      hasMatch: true,
      days: [],
      flags: [],
      generatedAt: '2026-10-05T08:00:00.000Z',
    },
  ],
  injuries: [{ ...SYNC('i-1'), zone: 'genou', status: 'guerie', declaredOn: '2026-10-01', healedOn: '2026-10-04', severeSigns: [] }],
  meta: [{ ...SYNC('meta-1'), key: 'custom', value: { a: 1 } }],
}

const V1_FILE = JSON.stringify({ app: 'prepa-rugby', schemaVersion: 1, exportedAt: '2026-10-05T20:00:00.000Z', tables: V1_TABLES })

beforeEach(async () => {
  await resetDb()
})

describe('sauvegarde au schéma 1 (fichier figé)', () => {
  it('est acceptée et chaque ligne est relue à l’identique', async () => {
    await importBackupText(V1_FILE)
    for (const [name, rows] of Object.entries(V1_TABLES)) {
      let stored = (await db.table(name).toArray()) as { key?: string }[]
      if (name === 'meta') stored = stored.filter((r) => r.key !== LAST_BACKUP_KEY)
      expect(stored, `table ${name}`).toEqual(rows)
    }
  })

  it('enregistre la date d’export comme date de dernière sauvegarde', async () => {
    await importBackupText(V1_FILE)
    const last = await db.meta.where('key').equals(LAST_BACKUP_KEY).first()
    expect(last?.value).toBe('2026-10-05T20:00:00.000Z')
  })
})
