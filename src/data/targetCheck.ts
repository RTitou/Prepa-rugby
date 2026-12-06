import { db } from './db'
import { nowIso, todayLocal } from './ids'
import { activeRows } from './repositories/base'
import { currentBest, type DatedSets } from '../engine/targets/currentBest'
import { isReached } from '../engine/targets/progress'
import type { PerformanceRecord } from '../types/records'
import type { PerformanceTarget } from '../types/target'

/*
 * Objectifs chiffrés atteints : vérifiés après un nouveau record, une séance terminée ou un résultat manuel. Lit la base
 * directement (pas les dépôts) pour éviter les imports circulaires avec recordsRepo et sessionLogRepo.
 */

/** Poids de corps : dernier record « poids », sinon celui du profil, sinon 0. */
async function bodyweight(): Promise<number> {
  const weights = (await activeRows(db.records)).filter((r) => r.test === 'poids').sort((a, b) => b.date.localeCompare(a.date))
  if (weights[0]) return weights[0].value
  const profile = (await activeRows(db.profile)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  return profile?.weightKg ?? 0
}

/** Données lues pour le meilleur niveau actuel (records, journaux terminés, poids de corps). */
export async function bestInputs(): Promise<{ records: PerformanceRecord[]; logs: DatedSets[]; bodyweightKg: number }> {
  const [records, logs, bw] = await Promise.all([activeRows(db.records), activeRows(db.sessionLogs), bodyweight()])
  return { records, logs: logs.filter((l) => l.status === 'terminee').map((l) => ({ date: l.date, sets: l.sets })), bodyweightKg: bw }
}

/** Marque atteints les objectifs en cours dont la valeur est atteinte ; renvoie ceux qui viennent de l'être. */
export async function markReachedTargets(today: string = todayLocal()): Promise<PerformanceTarget[]> {
  const targets = (await activeRows(db.targets)).filter((t) => t.achievedAt === null)
  if (targets.length === 0) return []
  const { records, logs, bodyweightKg } = await bestInputs()
  const reached: PerformanceTarget[] = []
  for (const t of targets) {
    const best = currentBest({ subject: t.subject, records, logs, manualResults: t.manualResults, bodyweightKg, today })
    if (best && best.date >= t.startDate && isReached(t, best.value)) {
      const done: PerformanceTarget = { ...t, achievedAt: nowIso(), updatedAt: nowIso() }
      await db.targets.put(done)
      reached.push(done)
    }
  }
  return reached
}
