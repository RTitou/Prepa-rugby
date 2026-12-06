import { activeInjuryZones } from '../engine/injuries/applyInjuries'
import { programWeek } from '../engine/season'
import { mondayOf } from '../engine/dates'
import { currentBest, lowerIsBetter, type Best } from '../engine/targets/currentBest'
import { targetProgress, type TargetProgress } from '../engine/targets/progress'
import { suggestTarget, type Suggestion } from '../engine/targets/suggestTarget'
import { getExercise } from '../reference/exercises/library'
import { eligibleExercise } from '../reference/targets/eligible'
import { lineOf } from '../types/profile'
import { getRecordTest } from '../types/records'
import type { PerformanceTarget, TargetSubject } from '../types/target'
import { getMeta, setMeta } from './repositories/metaRepo'
import { listInjuries } from './repositories/injuryRepo'
import { getProfile } from './repositories/profileRepo'
import { listTargets } from './repositories/targetRepo'
import { bestInputs } from './targetCheck'

/*
 * Objectifs chiffrés tels que les écrans les montrent : progression, meilleur niveau actuel, objectif de processus (séances faites
 * avec l'exercice, Williamson 2022), proposition pour un exercice choisi. Lecture seule, sauf le bandeau « objectif atteint ».
 */

export interface TargetView {
  target: PerformanceTarget
  label: string
  progress: TargetProgress
  /** Traction et dips : valeurs affichées en lest (1RM total − poids de corps). */
  bodyweightKg: number
  bodyweightLoad: boolean
  /** Séances terminées où l'exercice a été fait depuis le début de l'objectif (objectif de processus). */
  sessionsDone: number
}

export function subjectLabel(subject: TargetSubject): string {
  return subject.kind === 'exercise' ? (getExercise(subject.exerciseId)?.name ?? subject.exerciseId) : getRecordTest(subject.test).label
}

/** Valeur affichée : « 140 kg », « lest 20 kg », « 1,75 s », « 2 min 05 s », « 252 cm ». */
export function formatTargetValue(subject: TargetSubject, value: number, bodyweightKg = 0): string {
  const fr = (n: number, d: number) => n.toFixed(d).replace('.', ',').replace(/,0+$/, '')
  if (subject.kind === 'exercise') {
    if (eligibleExercise(subject.exerciseId)?.bodyweightLoad) return `lest ${fr(Math.max(0, value - bodyweightKg), 1)} kg`
    return `${fr(value, 1)} kg`
  }
  const def = getRecordTest(subject.test)
  if (def.unit === 'cm') return `${fr(value, 0)} cm`
  if (value >= 60) {
    const m = Math.floor(value / 60)
    return `${m} min ${String(Math.round(value - m * 60)).padStart(2, '0')} s`
  }
  return `${fr(value, 2)} s`
}

/** Écart restant affiché dans l'unité de la mesure (« 12 kg », « 0,05 s », « 8 cm »). */
export function formatGap(subject: TargetSubject, gap: number): string {
  const fr = (n: number, d: number) => n.toFixed(d).replace('.', ',').replace(/,0+$/, '')
  if (subject.kind === 'exercise') return `${fr(gap, 1)} kg`
  return getRecordTest(subject.test).unit === 'cm' ? `${fr(gap, 0)} cm` : `${fr(gap, 2)} s`
}

async function context(today: string) {
  const [inputs, injuries, profile] = await Promise.all([bestInputs(), listInjuries(), getProfile()])
  return { ...inputs, injuryZones: activeInjuryZones(injuries), profile, today }
}

function bestOf(subject: TargetSubject, manual: PerformanceTarget['manualResults'], ctx: Awaited<ReturnType<typeof context>>): Best | null {
  return currentBest({ subject, records: ctx.records, logs: ctx.logs, manualResults: manual, bodyweightKg: ctx.bodyweightKg, today: ctx.today })
}

/** Objectifs (en cours puis atteints) avec leur progression. */
export async function loadTargetViews(today: string): Promise<TargetView[]> {
  const [targets, ctx] = await Promise.all([listTargets(), context(today)])
  return targets.map((target) => {
    const best = bestOf(target.subject, target.manualResults, ctx)
    const sessionsDone =
      target.subject.kind === 'exercise'
        ? ctx.logs.filter((l) => l.date >= target.startDate && l.sets.some((s) => s.exerciseId === (target.subject as { exerciseId: string }).exerciseId)).length
        : 0
    return {
      target,
      label: subjectLabel(target.subject),
      progress: targetProgress(target, best, today, ctx.injuryZones),
      bodyweightKg: ctx.bodyweightKg,
      bodyweightLoad: target.subject.kind === 'exercise' && eligibleExercise(target.subject.exerciseId)?.bodyweightLoad === true,
      sessionsDone,
    }
  })
}

export interface Proposal {
  subject: TargetSubject
  label: string
  best: Best | null
  suggestion: Suggestion
  bodyweightKg: number
  lowerIsBetter: boolean
}

/** Proposition d'objectif pour un exercice ou un test choisi. */
export async function proposeTarget(subject: TargetSubject, today: string): Promise<Proposal> {
  const ctx = await context(today)
  const best = bestOf(subject, [], ctx)
  const profile = ctx.profile
  const suggestion: Suggestion = profile
    ? suggestTarget({
        subject,
        best,
        experience: profile.liftingExperience,
        offseason: programWeek(profile.trainingPhase, mondayOf(today)) !== null,
        player: { sex: profile.sex, line: lineOf(profile.position), level: profile.level },
        bodyweightKg: ctx.bodyweightKg,
        injuryZones: ctx.injuryZones,
        today,
      })
    : { kind: 'aucune', reason: 'Termine d’abord ton profil.' }
  return { subject, label: subjectLabel(subject), best, suggestion, bodyweightKg: ctx.bodyweightKg, lowerIsBetter: lowerIsBetter(subject) }
}

const CELEBRATED_KEY = 'targetsCelebrated'

/** Objectifs atteints dont le bandeau n'a pas encore été vu. */
export async function uncelebratedTargets(): Promise<PerformanceTarget[]> {
  const seen = (await getMeta<string[]>(CELEBRATED_KEY)) ?? []
  return (await listTargets()).filter((t) => t.achievedAt !== null && !seen.includes(t.id))
}

/** Le bandeau « Objectif atteint » ne s'affiche qu'une fois. */
export async function markCelebrated(ids: readonly string[]): Promise<void> {
  const seen = (await getMeta<string[]>(CELEBRATED_KEY)) ?? []
  await setMeta(CELEBRATED_KEY, [...new Set([...seen, ...ids])])
}
