import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { setClubDays } from '../../src/data/repositories/calendarRepo'
import { addObjective, listObjectives } from '../../src/data/repositories/objectiveRepo'
import { parseRaceTime } from '../../src/screens/profile/ObjectivesSection'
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

describe('épreuves parallèles dans les réglages', () => {
  it('ajoute un semi avec un temps visé : il apparaît dans la liste avec le compte à rebours et la phase', async () => {
    const user = userEvent.setup()
    renderAt('/profil')
    const section = await screen.findByRole('region', { name: 'Épreuves parallèles' })
    expect(within(section).getByText('Aucune épreuve prévue.')).toBeInTheDocument()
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
    expect(await within(section).findByText('Aucune épreuve prévue.')).toBeInTheDocument()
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
