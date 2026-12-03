import type { BodyZone } from '../../types/reference'
import type { PerformanceTarget } from '../../types/target'
import { diffDays } from '../dates'
import { lowerIsBetter, type Best } from './currentBest'
import { subjectInjured } from './suggestTarget'

/*
 * Avancement d'un objectif chiffré : pourcentage depuis la valeur de départ, écart et temps restants, état. Le sens dépend de la
 * mesure : plus bas = mieux pour un temps, plus haut = mieux pour une charge ou une distance. Fonction pure.
 */

export type TargetState = 'en-cours' | 'atteint' | 'echu' | 'en-pause'

export interface TargetProgress {
  state: TargetState
  /** 0 à 100. */
  percent: number
  /** Écart restant (toujours positif ou nul), dans l'unité de l'objectif. */
  remaining: number
  daysLeft: number
  best: number | null
}

export function isReached(target: Pick<PerformanceTarget, 'subject' | 'targetValue'>, value: number): boolean {
  return lowerIsBetter(target.subject) ? value <= target.targetValue : value >= target.targetValue
}

export function targetProgress(target: PerformanceTarget, best: Best | null, today: string, injuryZones: readonly BodyZone[] = []): TargetProgress {
  const value = best?.value ?? null
  const lower = lowerIsBetter(target.subject)
  const daysLeft = Math.max(0, diffDays(today, target.dueDate))
  const remaining = value === null ? Math.abs(target.targetValue - (target.startValue ?? target.targetValue)) : Math.max(0, lower ? value - target.targetValue : target.targetValue - value)
  let percent = 0
  if (value !== null) {
    const start = target.startValue ?? value
    const span = target.targetValue - start
    percent = span === 0 ? (isReached(target, value) ? 100 : 0) : Math.round(Math.min(1, Math.max(0, (value - start) / span)) * 100)
  }
  let state: TargetState = 'en-cours'
  if (target.achievedAt !== null || (value !== null && isReached(target, value))) state = 'atteint'
  else if (subjectInjured(target.subject, injuryZones)) state = 'en-pause'
  else if (today > target.dueDate) state = 'echu'
  return { state, percent: state === 'atteint' ? 100 : percent, remaining: state === 'atteint' ? 0 : remaining, daysLeft, best: value }
}
