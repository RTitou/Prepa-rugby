import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { setClubDays } from '../../src/data/repositories/calendarRepo'
import { addObjective, listObjectives } from '../../src/data/repositories/objectiveRepo'
import { formatRaceTimeInput, parseRaceTime } from '../../src/screens/profile/ObjectivesSection'
import { resetDb, seedProfile } from '../helpers'

// Jeudi 3 décembre 2026, 10 h.
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0, 0))
  await resetDb()
  await seedProfile()
  await setClubDays([
    { weekday: 2, intensity: 'lourd', durationMin: 90 },
    { weekday: 4, intensity: 'normal', durationMin: 90 },
  ])
})
afterEach(() => vi.useRealTimers())

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const SEMI = { kind: 'semi' as const, date: '2027-04-11', name: null, targetTimeSec: 6300, distanceKm: null, elevationM: null, hyroxDivision: null }

describe('temps visé', () => {
  it('lit h:mm pour un semi, min:s pour un 10 km, et h:mm:ss', () => {
    expect(parseRaceTime('1:45', 'semi')).toBe(6300)
    expect(parseRaceTime('1h45', 'semi')).toBe(6300)
    expect(parseRaceTime('48:30', '10km')).toBe(2910)
    expect(parseRaceTime('3:59:30', 'marathon')).toBe(14370)
    expect(parseRaceTime('', 'semi')).toBeNull()
    expect(parseRaceTime('vite', 'semi')).toBeNaN()
  })
})

describe('saisie du temps au clavier numérique', () => {
  it('ajoute les deux-points tout seuls : après le premier chiffre pour une épreuve longue, après deux pour un 10 km', () => {
    expect(['1', '14', '145', '1450', '14500', '123000'].map((d) => formatRaceTimeInput(d, 'semi'))).toEqual(['1', '1:4', '1:45', '1:45:0', '1:45:00', '12:30:00'])
    expect(['4', '48', '483', '4830', '10230'].map((d) => formatRaceTimeInput(d, '10km'))).toEqual(['4', '48', '48:3', '48:30', '1:02:30'])
    expect(formatRaceTimeInput('1h45', 'marathon')).toBe('1:45')
    expect(formatRaceTimeInput('1:45:00:99', 'semi')).toBe('14:50:09')
    expect(parseRaceTime(formatRaceTimeInput('14500', 'semi'), 'semi')).toBe(6300)
    expect(parseRaceTime(formatRaceTimeInput('4830', '10km'), '10km')).toBe(2910)
  })

  it('taper 145 pour un semi affiche 1:45 et enregistre 1 h 45', async () => {
    const user = userEvent.setup()
    renderAt('/profil')
    const section = await screen.findByRole('region', { name: 'Épreuves parallèles' })
    expect(within(section).getByText('Aucune épreuve prévue')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: '+ Ajouter une épreuve' }))
    const form = within(section).getByRole('form', { name: 'Nouvelle épreuve' })
    await user.click(within(form).getByLabelText('Semi-marathon'))
    await user.type(within(form).getByLabelText('Date'), '2027-04-11')
    await user.type(within(form).getByLabelText('Temps visé (facultatif)'), '145')
    expect(within(form).getByLabelText('Temps visé (facultatif)')).toHaveValue('1:45')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(async () => expect((await listObjectives())[0]?.targetTimeSec).toBe(6300))
    expect(await within(section).findByText(/Semi-marathon · J-129/)).toBeInTheDocument()
  })
})

describe('réglages repliables', () => {
  it('chaque section est repliée par défaut avec un résumé d’une ligne', async () => {
    renderAt('/profil')
    const club = await screen.findByRole('region', { name: 'Entraînements du club' })
    expect(club.querySelector('details')).not.toHaveAttribute('open')
    expect(within(club).getByText('mar. (lourd) · jeu.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Profil' })).getByText(/kg · Fédérale/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Phase de saison' })).getByText('En saison', { selector: '.settings__value' })).toBeInTheDocument()
  })
})

describe('épreuves parallèles dans les réglages', () => {
  it('ajoute un semi avec un temps visé : il apparaît dans la liste avec le compte à rebours et la phase', async () => {
    const user = userEvent.setup()
    renderAt('/profil')
    const section = await screen.findByRole('region', { name: 'Épreuves parallèles' })
    expect(within(section).getByText('Aucune épreuve prévue')).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: '+ Ajouter une épreuve' }))
    const form = within(section).getByRole('form', { name: 'Nouvelle épreuve' })
    await user.click(within(form).getByLabelText('Semi-marathon'))
    await user.type(within(form).getByLabelText('Date'), '2027-04-11')
    await user.type(within(form).getByLabelText('Temps visé (facultatif)'), '1:45')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))

    await waitFor(async () => expect(await listObjectives()).toHaveLength(1))
    expect((await listObjectives())[0]).toMatchObject({ kind: 'semi', date: '2027-04-11', targetTimeSec: 6300, createdOn: '2026-12-03' })
    expect(await within(section).findByText(/Objectif 1 h 45 · J-129/)).toBeInTheDocument()
    expect(within(section).getByRole('status')).toHaveTextContent('Épreuve ajoutée')
  })

  it('trail sans distance ou date passée : message d’erreur, rien n’est enregistré', async () => {
    const user = userEvent.setup()
    renderAt('/profil')
    const section = await screen.findByRole('region', { name: 'Épreuves parallèles' })
    await user.click(within(section).getByRole('button', { name: '+ Ajouter une épreuve' }))
    const form = within(section).getByRole('form', { name: 'Nouvelle épreuve' })
    await user.click(within(form).getByLabelText('Trail'))
    await user.type(within(form).getByLabelText('Date'), '2027-05-20')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('distance du trail')

    await user.click(within(form).getByLabelText('10 km'))
    await user.clear(within(form).getByLabelText('Date'))
    await user.type(within(form).getByLabelText('Date'), '2026-11-01')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(within(form).getByRole('alert')).toHaveTextContent('déjà passée'))
    expect(await listObjectives()).toHaveLength(0)
  })

  it('marathon en saison : avertissement sur la fiche ; suppression : la liste se vide', async () => {
    const user = userEvent.setup()
    await addObjective({ ...SEMI, kind: 'marathon', date: '2027-05-02' }, '2026-12-03')
    renderAt('/profil')
    const section = await screen.findByRole('region', { name: 'Épreuves parallèles' })
    expect(await within(section).findByText(/Épreuve longue en pleine saison de rugby/)).toBeInTheDocument()
    await user.click(within(section).getByRole('button', { name: 'Supprimer' }))
    expect(await within(section).findByText('Aucune épreuve prévue')).toBeInTheDocument()
    expect(await listObjectives()).toHaveLength(0)
  })

  it('modifie le temps visé d’une épreuve', async () => {
    const user = userEvent.setup()
    await addObjective(SEMI, '2026-12-03')
    renderAt('/profil')
    const section = await screen.findByRole('region', { name: 'Épreuves parallèles' })
    await user.click(await within(section).findByRole('button', { name: 'Modifier' }))
    const form = within(section).getByRole('form', { name: 'Modifier l’épreuve' })
    const time = within(form).getByLabelText('Temps visé (facultatif)')
    expect(time).toHaveValue('1:45')
    await user.clear(time)
    await user.type(time, '1:40')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(async () => expect((await listObjectives())[0]?.targetTimeSec).toBe(6000))
  })
})

describe('épreuve dans l’accueil, la semaine et la séance', () => {
  // 10 km le dimanche 17 janvier 2027 visé en 48 min : semaine du 30 novembre en phase base, J-45.
  const TEN_K = { ...SEMI, kind: '10km' as const, date: '2027-01-17', targetTimeSec: 2880 }

  it('l’accueil affiche le compte à rebours et la phase, rien sans épreuve en préparation', async () => {
    renderAt('/')
    await screen.findByRole('heading', { name: 'Accueil' })
    await screen.findByText(/Séance du jour/)
    expect(screen.queryByRole('region', { name: /10 km|Semi/ })).not.toBeInTheDocument()
  })

  it('compte à rebours : jours restants, phase et objectif', async () => {
    await addObjective(TEN_K, '2026-12-03')
    renderAt('/')
    const card = await screen.findByRole('region', { name: '10 km' })
    expect(within(card).getByText('Dans 45 jours')).toBeInTheDocument()
    expect(within(card).getByText(/Phase base · \d+ séances? de course cette semaine · objectif 48 min/)).toBeInTheDocument()
  })

  it('la semaine suivante montre les séances de course avec leur icône', async () => {
    const user = userEvent.setup()
    await addObjective(TEN_K, '2026-12-03')
    renderAt('/semaine')
    await screen.findByRole('heading', { name: 'Semaine' })
    await user.click(screen.getByRole('button', { name: 'Semaine suivante' }))
    const icons = await screen.findAllByRole('img', { name: 'Course à pied' })
    expect(icons.length).toBeGreaterThan(0)
  })

  it('une séance de course affiche son allure et se termine sans charge ; sa charge compte', async () => {
    const user = userEvent.setup()
    await addObjective(TEN_K, '2026-12-03')
    const { ensureWeekPlan } = await import('../../src/data/repositories/planRepo')
    const plan = await ensureWeekPlan('2026-12-07', '2026-12-03')
    const run = plan!.days.find((d) => d.session?.kind === 'course')!.session!
    renderAt(`/seance/${run.id}`)
    expect(await screen.findByText(/min\/km/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Terminer/ }))
    await user.type(screen.getByLabelText('RPE de la séance (0 à 10)'), '6')
    await user.click(screen.getByRole('button', { name: 'Enregistrer la séance' }))
    const { db } = await import('../../src/data/db')
    const { loadsFromLogs } = await import('../../src/engine/load/sessionLoad')
    await waitFor(async () => {
      const logs = await db.sessionLogs.toArray()
      expect(logs[0]).toMatchObject({ status: 'terminee', sessionRpe: 6, durationMin: run.durationMin })
      expect(loadsFromLogs(logs)).toEqual([{ date: run.date, source: 'appli', rpe: 6, durationMin: run.durationMin }])
    })
  })
})
