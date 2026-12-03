import { describe, expect, it } from 'vitest'
import { addDays, diffDays } from '../../src/engine/dates'
import { buildWeek, type BuildWeekInput, type ClubLite } from '../../src/engine/week-builder/buildWeek'
import { getExercise } from '../../src/reference/exercises/library'
import type { RaceLite } from '../../src/types/objective'
import type { DayPlan, Session } from '../../src/types/plan'

// Joueur 6-24 mois, club mardi (lourd) et jeudi, semi le dimanche 11 avril 2027.
const SEMI: RaceLite = { kind: 'semi', date: '2027-04-11', name: null, targetTimeSec: 6300, distanceKm: null, createdOn: '2026-12-01' }
const RACE_MONDAY = '2027-04-05'
const CLUB: ClubLite[] = [
  { weekday: 2, intensity: 'lourd', durationMin: 90 },
  { weekday: 4, intensity: 'normal', durationMin: 90 },
]
const saturday = (monday: string) => addDays(monday, 5)

function input(weekStart: string, overrides: Partial<BuildWeekInput> = {}, race: RaceLite | null = SEMI): BuildWeekInput {
  return {
    weekStart,
    today: weekStart,
    profile: { position: 9, sex: 'homme', liftingExperience: '6-24-mois', ...(race ? { objectives: [race] } : {}) },
    clubDays: CLUB,
    matches: [],
    cycleIndex: 0,
    ...overrides,
  }
}

const sessions = (days: DayPlan[]): Session[] => days.flatMap((d) => (d.session ? [d.session] : []))
const runs = (days: DayPlan[]) => sessions(days).filter((s) => s.kind === 'course' && s.slot !== 'epreuve')

/** Aucune course à MD-1, MD+1, jour de match ou de club lourd ; chaque course porte une raison « objectif ». */
function expectRunRules(days: DayPlan[], events: string[]) {
  for (const d of days) {
    const s = d.session
    if (!s || s.kind !== 'course' || s.slot === 'epreuve') continue
    expect(events, `course un jour d'événement (${d.date})`).not.toContain(d.date)
    for (const e of events) {
      const gap = diffDays(d.date, e)
      expect(gap === 1 || gap === -1, `course à MD±1 (${d.date})`).toBe(false)
    }
    expect(d.club?.intensity, `course un jour de club lourd (${d.date})`).not.toBe('lourd')
    expect(s.reasons.some((r) => r.source === 'objectif')).toBe(true)
  }
}

describe('semaine avec une épreuve parallèle', () => {
  it('à 10 semaines du semi, match samedi, club le mardi : phase base, course sur un jour libre hors MD-1 et MD+1', () => {
    const monday = addDays(RACE_MONDAY, -70)
    const matches = [{ date: saturday(addDays(monday, -7)), time: null }, { date: saturday(monday), time: null }]
    const week = buildWeek(input(monday, { matches, clubDays: [CLUB[0]!] }))
    const r = runs(week.days)
    expect(r.length).toBeGreaterThan(0)
    expect(r.every((s) => s.reasons.some((x) => x.code === 'objectif-base'))).toBe(true)
    expectRunRules(week.days, matches.map((m) => m.date))
    // Le rugby reste en place : deux séances de musculation.
    expect(sessions(week.days).filter((s) => s.kind === 'muscu')).toHaveLength(2)
  })

  it('semaine de match pleine (club mardi et jeudi, deux musculations) : le rugby passe d’abord, la course est signalée', () => {
    const monday = addDays(RACE_MONDAY, -70)
    const matches = [{ date: saturday(addDays(monday, -7)), time: null }, { date: saturday(monday), time: null }]
    const week = buildWeek(input(monday, { matches }))
    expect(sessions(week.days).filter((s) => s.kind === 'muscu')).toHaveLength(2)
    expect(week.days[6]!.session?.kind).toBe('recuperation')
    expectRunRules(week.days, matches.map((m) => m.date))
    if (runs(week.days).length === 0) expect(week.flags.map((f) => f.code)).toContain('course-sans-creneau')
  })

  it('semaine sans match en phase spécifique : la qualité de course remplace le conditionnement rugby', () => {
    const monday = addDays(RACE_MONDAY, -21)
    const week = buildWeek(input(monday))
    const all = sessions(week.days)
    expect(all.some((s) => s.kind === 'conditionnement')).toBe(false)
    const quality = all.filter((s) => s.slot === 'course-qualite')
    expect(quality.length).toBeGreaterThan(0)
    expect(quality[0]!.reasons.map((x) => x.code)).toContain('qualite-remplace-conditionnement')
    expectRunRules(week.days, [])
    // Sans épreuve, la même semaine a son conditionnement rugby.
    expect(sessions(buildWeek(input(monday, {}, null)).days).some((s) => s.kind === 'conditionnement')).toBe(true)
  })

  it('semaine de l’épreuve : l’épreuve le dimanche, pas de jambes lourdes à moins de 4 jours, affûtage de la musculation', () => {
    const week = buildWeek(input(RACE_MONDAY))
    const raceDay = week.days.find((d) => d.date === SEMI.date)!
    expect(raceDay.kind).toBe('epreuve')
    expect(raceDay.session?.slot).toBe('epreuve')
    expect(raceDay.match).toBeNull()
    for (const s of sessions(week.days)) {
      if (s.slot === 'bas-force' || s.slot === 'puissance') expect(diffDays(s.date, SEMI.date)).toBeGreaterThanOrEqual(4)
    }
    const legs = sessions(week.days).filter((s) => s.slot === 'bas-force' || s.slot === 'corps-entier' || s.slot === 'puissance')
    for (const s of legs) expect(s.reasons.map((r) => r.code)).toContain('affutage-muscu')
    // Veille de l'épreuve : activation légère seulement.
    const eve = week.days.find((d) => d.date === addDays(SEMI.date, -1))!
    expect(eve.session === null || eve.session.kind === 'activation').toBe(true)
    expectRunRules(week.days, [SEMI.date])
  })

  it('après l’épreuve : récupération le lendemain, ni jambes lourdes ni course intense pendant 5 jours', () => {
    const week = buildWeek(input(addDays(RACE_MONDAY, 7), { matches: [] }))
    expect(week.days[0]!.session?.kind).toBe('recuperation')
    for (const s of sessions(week.days)) {
      if (s.slot === 'bas-force' || s.slot === 'puissance') expect(s.date > '2027-04-16').toBe(true)
      if (s.kind === 'conditionnement') expect(s.date > '2027-04-16').toBe(true)
    }
  })

  it('épreuve et match à moins de 72 h : signalement, aucune séance intense entre les deux', () => {
    const matches = [{ date: saturday(RACE_MONDAY), time: '15:00' }]
    const week = buildWeek(input(RACE_MONDAY, { matches }))
    expect(week.flags.map((f) => f.code)).toContain('epreuve-match-rapproches')
    const sat = week.days.find((d) => d.date === saturday(RACE_MONDAY))!
    expect(sat.kind).toBe('match')
    expect(week.days.find((d) => d.date === SEMI.date)!.kind).toBe('epreuve')
    expectRunRules(week.days, [sat.date, SEMI.date])
  })

  it('blessure au genou : aucune course sur la zone, remplacée par un cardio sans impact', () => {
    const week = buildWeek(input(addDays(RACE_MONDAY, -21), { context: { injuryZones: ['genou'] } }))
    for (const s of sessions(week.days)) {
      for (const e of s.exercises) expect(getExercise(e.exerciseId)?.zones, `${s.slot} : ${e.exerciseId}`).not.toContain('genou')
    }
    const r = runs(week.days)
    expect(r.length).toBeGreaterThan(0)
    expect(r.some((s) => s.exercises.some((e) => e.replaces !== undefined))).toBe(true)
  })

  it('commotion : plan suspendu, ni course ni épreuve', () => {
    const week = buildWeek(input(RACE_MONDAY, { context: { suspended: true, injuryZones: ['tete'] } }))
    expect(sessions(week.days)).toHaveLength(0)
  })

  it('Hyrox en phase spécifique : séance « course + ateliers » à la place du conditionnement', () => {
    const hyrox: RaceLite = { ...SEMI, kind: 'hyrox', targetTimeSec: null }
    const week = buildWeek(input(addDays(RACE_MONDAY, -21), {}, hyrox))
    const h = sessions(week.days).filter((s) => s.slot === 'hyrox')
    expect(h).toHaveLength(1)
    expect(h[0]!.exercises.map((e) => e.exerciseId)).toContain('hyrox-run')
    expect(sessions(week.days).some((s) => s.kind === 'conditionnement')).toBe(false)
  })

  it('intersaison ATP : le jour conditioning devient la séance de qualité de course', () => {
    const monday = addDays(RACE_MONDAY, -21)
    const week = buildWeek(input(monday, { profile: { position: 9, sex: 'homme', liftingExperience: '6-24-mois', programWeek: 3, objectives: [SEMI] } }))
    const wednesday = week.days[2]!
    expect(wednesday.session?.slot).toBe('course-qualite')
    expect(wednesday.session?.reasons.map((r) => r.code)).toContain('qualite-remplace-conditionnement')
    expect(sessions(week.days).some((s) => s.slot === 'atp-lower')).toBe(true)
  })

  it('marathon en saison : plan produit avec l’avertissement', () => {
    const marathon: RaceLite = { ...SEMI, kind: 'marathon' }
    const week = buildWeek(input(addDays(RACE_MONDAY, -35), {}, marathon))
    expect(week.flags.map((f) => f.code)).toContain('epreuve-longue-saison')
    expect(runs(week.days).length).toBeGreaterThan(0)
  })

  it('aucune épreuve, ou épreuve passée et récupérée : semaine identique à celle sans épreuve', () => {
    const monday = addDays(RACE_MONDAY, 28)
    const matches = [{ date: saturday(monday), time: null }]
    const without = buildWeek(input(monday, { matches }, null))
    expect(buildWeek(input(monday, { matches }))).toEqual(without)
    expect(buildWeek(input(monday, { matches, profile: { position: 9, sex: 'homme', liftingExperience: '6-24-mois', objectives: [] } }, null))).toEqual(without)
  })
})
