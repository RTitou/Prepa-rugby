import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { addRecord } from '../../src/data/repositories/recordsRepo'
import { addManualResult, addTarget, listActiveTargets, listTargets } from '../../src/data/repositories/targetRepo'
import { resetDb, seedProfile } from '../helpers'

// Jeudi 3 décembre 2026, 10 h.
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0, 0))
  await resetDb()
  await seedProfile()
})
afterEach(() => vi.useRealTimers())

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

const SQUAT = { kind: 'exercise' as const, exerciseId: 'back-squat' }

async function seedSquatRecord() {
  await addRecord({ test: 'squat', value: 100, unit: 'kg', reps: 1, date: '2026-11-20', variant: 'back-squat' })
}

describe('objectifs chiffrés dans Records', () => {
  it('cocher deux exercices avec un niveau connu : une proposition chacun, acceptée, puis suivie avec sa progression', async () => {
    await seedSquatRecord()
    await addRecord({ test: 'developpe-couche', value: 80, unit: 'kg', reps: 1, date: '2026-11-20' })
    const user = userEvent.setup()
    renderAt('/records')
    const section = await screen.findByRole('region', { name: 'Mes objectifs' })
    await user.click(within(section).getByRole('button', { name: 'Choisir mes exercices' }))
    await user.click(within(section).getByRole('checkbox', { name: 'Squat arrière' }))
    await user.click(within(section).getByRole('checkbox', { name: 'Développé couché' }))
    await user.click(within(section).getByRole('button', { name: 'Valider' }))

    const squat = await within(section).findByRole('region', { name: 'Objectif : Squat arrière' })
    const bench = await within(section).findByRole('region', { name: 'Objectif : Développé couché' })
    expect(await within(squat).findByText(/Niveau actuel : 100 kg/)).toBeInTheDocument()
    expect(within(squat).getByText(/Proposé :/)).toBeInTheDocument()
    expect(within(squat).getByText(/Pourquoi :/)).toBeInTheDocument()

    await user.click(within(squat).getByRole('button', { name: 'Accepter' }))
    await user.click(await within(bench).findByRole('button', { name: 'Accepter' }))
    await waitFor(async () => expect(await listActiveTargets()).toHaveLength(2))
    const [target] = (await listActiveTargets()).filter((t) => t.subject.kind === 'exercise' && t.subject.exerciseId === 'back-squat')
    expect(target).toMatchObject({ origin: 'propose', startValue: 100, startDate: '2026-12-03' })
    expect(target!.targetValue).toBeGreaterThan(100)

    await waitFor(() => expect(within(section).getAllByRole('progressbar')).toHaveLength(2))
    expect(within(section).getAllByText(/Il te reste/)).toHaveLength(2)
  })

  it('sans niveau connu : pas de proposition, le joueur saisit sa valeur et son échéance', async () => {
    const user = userEvent.setup()
    renderAt('/records')
    const section = await screen.findByRole('region', { name: 'Mes objectifs' })
    await user.click(within(section).getByRole('button', { name: 'Choisir mes exercices' }))
    await user.click(within(section).getByRole('checkbox', { name: 'Squat arrière' }))
    await user.click(within(section).getByRole('button', { name: 'Valider' }))

    const card = await within(section).findByRole('region', { name: 'Objectif : Squat arrière' })
    expect(await within(card).findByText(/Fais une première séance avec cet exercice/)).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Accepter' })).toBeNull()
    await user.click(within(card).getByRole('button', { name: 'Choisir ma valeur' }))
    const form = within(card).getByRole('form', { name: 'Valeur visée' })
    await user.type(within(form).getByLabelText('Charge visée (kg, 1 répétition)'), '120')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer l’objectif' }))

    await waitFor(async () => expect(await listActiveTargets()).toHaveLength(1))
    expect((await listActiveTargets())[0]).toMatchObject({ targetValue: 120, origin: 'joueur', dueDate: '2027-02-25' })
  })

  it('échéance hors limites : message d’erreur, rien n’est enregistré', async () => {
    const user = userEvent.setup()
    renderAt('/records')
    const section = await screen.findByRole('region', { name: 'Mes objectifs' })
    await user.click(within(section).getByRole('button', { name: 'Choisir mes exercices' }))
    await user.click(within(section).getByRole('checkbox', { name: 'Squat arrière' }))
    await user.click(within(section).getByRole('button', { name: 'Valider' }))
    const card = await within(section).findByRole('region', { name: 'Objectif : Squat arrière' })
    await user.click(await within(card).findByRole('button', { name: 'Choisir ma valeur' }))
    const form = within(card).getByRole('form', { name: 'Valeur visée' })
    await user.type(within(form).getByLabelText('Charge visée (kg, 1 répétition)'), '120')
    await user.clear(within(form).getByLabelText('Échéance'))
    await user.type(within(form).getByLabelText('Échéance'), '2026-12-05')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer l’objectif' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('Choisis une échéance')
    expect(await listTargets()).toHaveLength(0)
  })

  it('supprimer demande une confirmation', async () => {
    await addTarget({ subject: SQUAT, targetValue: 120, unit: 'kg', startValue: 100, dueDate: '2027-01-28', origin: 'joueur' }, '2026-12-03')
    const user = userEvent.setup()
    renderAt('/records')
    const section = await screen.findByRole('region', { name: 'Mes objectifs' })
    await user.click(await within(section).findByRole('button', { name: 'Supprimer' }))
    const confirm = within(section).getByRole('group', { name: 'Confirmer la suppression' })
    await user.click(within(confirm).getByRole('button', { name: 'Garder' }))
    expect(await listTargets()).toHaveLength(1)

    await user.click(within(section).getByRole('button', { name: 'Supprimer' }))
    await user.click(within(section).getByRole('button', { name: 'Oui, supprimer' }))
    await waitFor(async () => expect(await listTargets()).toHaveLength(0))
  })

  it('un résultat ajouté à la main atteint l’objectif : il passe dans l’historique', async () => {
    await seedSquatRecord()
    await addTarget({ subject: SQUAT, targetValue: 110, unit: 'kg', startValue: 100, dueDate: '2027-01-28', origin: 'joueur' }, '2026-12-03')
    const user = userEvent.setup()
    renderAt('/records')
    const section = await screen.findByRole('region', { name: 'Mes objectifs' })
    await user.click(await within(section).findByRole('button', { name: 'Ajouter un résultat' }))
    const form = within(section).getByRole('form', { name: 'Ajouter un résultat' })
    await user.type(within(form).getByLabelText('Charge (kg)'), '112')
    await user.click(within(form).getByRole('button', { name: 'Enregistrer le résultat' }))

    expect(await within(section).findByText('Objectifs atteints (1)')).toBeInTheDocument()
    expect((await listTargets())[0]!.achievedAt).not.toBeNull()
    expect(within(section).getByRole('button', { name: 'Objectif suivant' })).toBeInTheDocument()
  })
})

describe('objectifs chiffrés sur l’accueil', () => {
  it('carte « Tes objectifs » avec la progression, puis bandeau « Objectif atteint » affiché une seule fois', async () => {
    await seedSquatRecord()
    const t = await addTarget({ subject: SQUAT, targetValue: 110, unit: 'kg', startValue: 100, dueDate: '2027-01-28', origin: 'joueur' }, '2026-12-03')
    const user = userEvent.setup()
    renderAt('/')
    const card = await screen.findByRole('region', { name: 'Tes objectifs' })
    expect(within(card).getByText(/Squat arrière · 110 kg/)).toBeInTheDocument()
    expect(within(card).getByRole('progressbar', { name: 'Progression : Squat arrière' })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: 'Objectif atteint' })).toBeNull()

    await addManualResult(t.id, { date: '2026-12-03', loadKg: 112, reps: 1 })
    const banner = await screen.findByRole('status', { name: 'Objectif atteint' })
    expect(banner).toHaveTextContent('Squat arrière')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Tes objectifs' })).toBeNull())

    await user.click(within(banner).getByRole('button', { name: 'Merci !' }))
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Objectif atteint' })).toBeNull())
  })
})
