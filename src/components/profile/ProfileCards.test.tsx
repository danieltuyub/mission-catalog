import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({
  canEditProfile: vi.fn(),
  getProfileDetails: vi.fn(),
  updateProfileDetails: vi.fn(),
  getSkillChoices: vi.fn(),
  setUserSkills: vi.fn(),
  getTrainingChoices: vi.fn(),
  setUserTrainings: vi.fn(),
  listBackers: vi.fn(),
  addBacker: vi.fn(),
  updateBacker: vi.fn(),
  deleteBacker: vi.fn(),
  getSender: vi.fn(),
  addSender: vi.fn(),
  updateSender: vi.fn(),
  deleteSender: vi.fn(),
  getVerificationStates: vi.fn(),
  getContentDates: vi.fn(),
  verifyProfile: vi.fn(),
}))
const getProfileReview = vi.hoisted(() => vi.fn())
vi.mock('../../services/profileReview', () => ({ getProfileReview }))
const pinSvc = vi.hoisted(() => ({ canReadProfilePin: vi.fn(), getProfileLocation: vi.fn(), setShowOnMap: vi.fn(), submitProfilePin: vi.fn() }))
vi.mock('../../services/profilePins', () => pinSvc)
vi.mock('../../services/pinService', () => ({ getPins: vi.fn(async () => []) }))
vi.mock('../../pages/account/RequestsSection', () => ({ RequestImage: ({ path }: { path: string }) => <p>foto {path}</p> }))
// Leaflet needs a real browser: a stand-in that picks a fixed point.
vi.mock('./LocationPicker', () => ({
  default: ({ position, onPick }: { position: number[] | null; onPick: (p: [number, number]) => void }) => (
    <button type="button" onClick={() => onPick([19.4, -99.1])}>
      mapa {position?.join(',')}
    </button>
  ),
}))
vi.mock('../../services/profileDetails', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/profileDetails')>()),
  ...svc,
}))

import { getAuthSnapshot } from '../../services/authService'
import { ContentChangedError } from '../../services/profileDetails'
import { ADMIN, SIGNED_OUT, SUBSCRIBER } from '../../test/auth'
import ProfileCards from './ProfileCards'

const VALIDATOR = { ...SUBSCRIBER, userId: 'val-1', permissions: ['profiles.verify'] }
const DATES = { testimony: '2026-11-01T10:00:00.123456+00:00', spiritual_skills: null }

const area = (id: string, nameEs: string, position: number, active = true) => ({ id, nameEs, nameEn: id, active, position })
const BUILDING = area('building', 'Construcción', 1)
const SKILLS = [
  { id: 'm1', category: 'manual', nameEs: 'Plomería', nameEn: 'Plumbing', active: true, area: BUILDING },
  { id: 'm2', category: 'manual', nameEs: 'Herrería', nameEn: 'Smithing', active: false, area: BUILDING },
  { id: 's1', category: 'spiritual', nameEs: 'Enseñar', nameEn: 'Teaching', active: true, area: null },
]
const NO_PIN = { authorized: false, visible: false, showOnMap: false, request: null }
const backer = (n: number) => ({ id: `b${n}`, kind: 'church', name: `Iglesia ${n}`, phone: '123', email: '' })

beforeEach(() => {
  Object.values(svc).forEach((f) => f.mockReset().mockResolvedValue(undefined))
  svc.canEditProfile.mockResolvedValue(true)
  svc.getProfileDetails.mockResolvedValue({ household: 'person', testimony: 'Antes', homeCountry: '', homeDescription: '' })
  svc.getSkillChoices.mockResolvedValue({ catalog: SKILLS, selected: [] })
  svc.getTrainingChoices.mockResolvedValue({ catalog: [{ id: 't1', name: 'CFTN', active: true }], selected: [], years: {}, places: {} })
  svc.listBackers.mockResolvedValue([])
  svc.getSender.mockResolvedValue(null)
  svc.getVerificationStates.mockResolvedValue({ testimony: 'none', spiritual_skills: 'none' })
  svc.getContentDates.mockResolvedValue(DATES)
  Object.values(pinSvc).forEach((f) => f.mockReset().mockResolvedValue(undefined))
  pinSvc.canReadProfilePin.mockResolvedValue(true)
  pinSvc.getProfileLocation.mockResolvedValue(NO_PIN)
  getProfileReview.mockReset().mockResolvedValue({ pending: { testimony: false, spiritual_skills: false } })
})
afterEach(() => {
  vi.mocked(getAuthSnapshot).mockReturnValue(SIGNED_OUT)
})

const card = async (name: string) => {
  const form = await screen.findByRole('form', { name })
  return within(form)
}
/** Opens a card with its pencil. */
const open = async (name: string) => userEvent.click(await screen.findByRole('button', { name: `Editar ${name}` }))
const edit = async (name: string) => {
  await open(name)
  return card(name)
}
const save = (form: ReturnType<typeof within>) => userEvent.click(form.getByRole('button', { name: 'Guardar' }))

describe('ProfileCards', () => {
  it('has no location card in a sheet just to be read', async () => {
    render(<ProfileCards userId="u1" viewOnly />)
    expect(await screen.findByText('Antes')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Ubicación actual' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Editar/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Solo lectura/)).not.toBeInTheDocument()
    expect(pinSvc.canReadProfilePin).not.toHaveBeenCalled()
    expect(svc.canEditProfile).not.toHaveBeenCalled()
  })

  it('shows only the declared residence to who may not see the pin', async () => {
    svc.canEditProfile.mockResolvedValue(false)
    pinSvc.canReadProfilePin.mockResolvedValue(false)
    svc.getProfileDetails.mockResolvedValue({ household: 'person', testimony: 'Antes', homeCountry: 'España', homeDescription: 'Cerca del mar' })
    render(<ProfileCards userId="u1" />)
    expect(await screen.findByText('Cerca del mar')).toBeInTheDocument()
    expect(pinSvc.getProfileLocation).not.toHaveBeenCalled()
  })

  it('saves only what changed in the testimony card', async () => {
    render(<ProfileCards userId="u1" />)
    const form = await edit('Tipo y testimonio')
    await userEvent.click(form.getByRole('radio', { name: 'Familia' }))
    await save(form)
    expect(svc.updateProfileDetails).toHaveBeenCalledWith('u1', { household: 'family' })
    expect(await form.findByRole('status')).toHaveTextContent('Cambios guardados')
    // Read once on opening and once after saving: with the testimony unchanged there is nothing to warn about.
    await waitFor(() => expect(svc.getVerificationStates).toHaveBeenCalledTimes(2))
  })

  it('reads as text until the pencil, and cancelling drops the changes', async () => {
    render(<ProfileCards userId="u1" />)
    const form = await card('Habilidades')
    expect(form.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(form.queryByRole('button')).not.toBeInTheDocument()
    await open('Habilidades')
    expect(form.getByRole('button', { name: 'Guardar' })).toBeDisabled()
    await userEvent.click(form.getByRole('checkbox', { name: 'Plomería' }))
    expect(form.getByRole('button', { name: 'Guardar' })).toBeEnabled()
    await userEvent.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(form.queryByText('Plomería')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Editar Habilidades' })).toHaveFocus()
    expect(svc.setUserSkills).not.toHaveBeenCalled()
  })

  it('shows only the held skills to who may not edit', async () => {
    svc.canEditProfile.mockResolvedValue(false)
    svc.getSkillChoices.mockResolvedValue({ catalog: SKILLS, selected: ['s1'] })
    render(<ProfileCards userId="u1" />)
    const form = await card('Habilidades')
    expect(form.getByText('Enseñar')).toBeInTheDocument()
    expect(form.queryByText('Plomería')).not.toBeInTheDocument()
    expect(form.getByText('Ninguna')).toBeInTheDocument()
    expect(form.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('warns before saving over a verified testimony', async () => {
    svc.getVerificationStates.mockResolvedValue({ testimony: 'verified', spiritual_skills: 'none' })
    render(<ProfileCards userId="u1" />)
    const form = await edit('Tipo y testimonio')
    await userEvent.type(form.getByLabelText('Testimonio'), ' y después ')
    await save(form)
    expect(await form.findByRole('alert')).toHaveTextContent('pendiente de nueva validación')
    await userEvent.click(form.getByRole('button', { name: 'Cancelar' }))
    expect(svc.updateProfileDetails).not.toHaveBeenCalled()

    await save(form)
    await userEvent.click(await form.findByRole('button', { name: 'Guardar de todos modos' }))
    expect(svc.updateProfileDetails).toHaveBeenCalledWith('u1', { testimony: 'Antes y después' })
    // The status card reads again.
    await waitFor(() => expect(svc.getVerificationStates).toHaveBeenCalledTimes(4))
  })

  it('saves the changed skill category and never offers an inactive skill', async () => {
    render(<ProfileCards userId="u1" />)
    const form = await edit('Habilidades')
    expect(form.queryByRole('checkbox', { name: 'Herrería' })).not.toBeInTheDocument()
    await userEvent.click(form.getByRole('checkbox', { name: 'Plomería' }))
    await save(form)
    await form.findByRole('status')
    expect(svc.setUserSkills.mock.calls).toEqual([['u1', 'manual', ['m1']]])
  })

  it('groups the professions by area and offers none of an inactive one', async () => {
    const retired = { id: 'm3', category: 'manual', nameEs: 'Odontología', nameEn: 'Dentistry', active: true, area: area('health', 'Salud', 2, false) }
    svc.getSkillChoices.mockResolvedValue({ catalog: [...SKILLS, retired], selected: [] })
    render(<ProfileCards userId="u1" />)
    const form = await edit('Habilidades')
    expect(within(form.getByRole('group', { name: 'Construcción' })).getByRole('checkbox', { name: 'Plomería' })).toBeInTheDocument()
    expect(form.queryByRole('checkbox', { name: 'Odontología' })).not.toBeInTheDocument()
    expect(form.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('searches a long list, keeping what is chosen in sight', async () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...SKILLS[0], id: `x${i}`, nameEs: `Oficio ${i}` }))
    svc.getSkillChoices.mockResolvedValue({ catalog: [...many, { ...SKILLS[0], id: 'd', nameEs: 'Odontología' }], selected: ['x3'] })
    render(<ProfileCards userId="u1" />)
    const form = await edit('Habilidades')
    // Closed: only the chosen one.
    expect(form.getAllByRole('checkbox')).toHaveLength(1)
    await userEvent.click(form.getByRole('button', { name: /Construcción/ }))
    expect(form.getAllByRole('checkbox')).toHaveLength(31)
    await userEvent.type(form.getByRole('searchbox'), 'odontologia{Enter}')
    expect(form.getAllByRole('checkbox')).toHaveLength(2)
    expect(svc.setUserSkills).not.toHaveBeenCalled()
  })

  it('keeps the place of a training behind a pin, and saves a changed one', async () => {
    svc.getTrainingChoices.mockResolvedValue({ catalog: [{ id: 't1', name: 'CFTN', active: true }], selected: ['t1'], years: {}, places: { t1: 'Puebla' } })
    const user = userEvent.setup()
    render(<ProfileCards userId="u1" />)
    const card = within(await screen.findByRole('form', { name: 'Capacitación' }))
    expect(card.queryByText('Puebla')).not.toBeInTheDocument()
    await user.click(card.getByRole('button', { name: 'Lugar de CFTN: Puebla' }))
    expect(card.getByText('Puebla')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Editar Capacitación' }))
    await user.clear(card.getByRole('textbox', { name: 'Lugar de CFTN' }))
    await user.type(card.getByRole('textbox', { name: 'Lugar de CFTN' }), ' Mérida ')
    await user.click(card.getByRole('button', { name: 'Guardar' }))
    expect(svc.setUserTrainings).toHaveBeenCalledWith('u1', ['t1'], {}, { t1: 'Mérida' })
  })

  it('shows the year of a training, and saves a changed one', async () => {
    svc.getTrainingChoices.mockResolvedValue({ catalog: [{ id: 't1', name: 'CFTN', active: true }], selected: ['t1'], years: { t1: 2021 }, places: {} })
    const user = userEvent.setup()
    render(<ProfileCards userId="u1" />)
    const card = within(await screen.findByRole('form', { name: 'Capacitación' }))
    expect(card.getByRole('listitem')).toHaveTextContent('CFTN· 2021')
    await user.click(screen.getByRole('button', { name: 'Editar Capacitación' }))
    await user.selectOptions(card.getByRole('combobox', { name: 'Año de CFTN' }), '2023')
    await user.click(card.getByRole('button', { name: 'Guardar' }))
    expect(svc.setUserTrainings).toHaveBeenCalledWith('u1', ['t1'], { t1: 2023 }, {})
  })

  it('warns before changing verified spiritual skills', async () => {
    svc.getVerificationStates.mockResolvedValue({ testimony: 'none', spiritual_skills: 'verified' })
    render(<ProfileCards userId="u1" />)
    const form = await edit('Habilidades')
    await userEvent.click(form.getByRole('checkbox', { name: 'Enseñar' }))
    await save(form)
    expect(await form.findByRole('button', { name: 'Guardar de todos modos' })).toBeInTheDocument()
    expect(svc.setUserSkills).not.toHaveBeenCalled()
  })

  it('refuses a country that is not on the list, and saves the list spelling', async () => {
    render(<ProfileCards userId="u1" />)
    const form = await edit('Tipo y testimonio')
    const country = form.getByRole('combobox', { name: 'País de origen' })
    expect(form.queryByLabelText('Descripción del origen')).not.toBeInTheDocument()
    await userEvent.type(country, 'Narnia')
    await save(form)
    expect(form.getByRole('alert')).toHaveTextContent('Elige un país de la lista')
    expect(svc.updateProfileDetails).not.toHaveBeenCalled()
    await userEvent.clear(country)
    await userEvent.type(country, 'mexico')
    await userEvent.tab()
    await save(form)
    expect(svc.updateProfileDetails).toHaveBeenCalledWith('u1', { homeCountry: 'México' })
  })

  it('asks a new reference for a phone or an email', async () => {
    render(<ProfileCards userId="u1" />)
    await open('Referencias')
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar referencia' }))
    const form = await card('Nueva referencia')
    await userEvent.type(form.getByLabelText('Nombre'), 'Casa')
    await save(form)
    expect(form.getByRole('alert')).toHaveTextContent('Escribe un teléfono o un correo')
    await userEvent.type(form.getByLabelText('Correo'), 'c@b.com')
    await save(form)
    expect(svc.addBacker).toHaveBeenCalledWith('u1', { kind: 'church', name: 'Casa', phone: '', email: 'c@b.com' })
    await waitFor(() => expect(svc.listBackers).toHaveBeenCalledTimes(2))
  })

  it('stops at five references and asks before deleting one', async () => {
    svc.listBackers.mockResolvedValue([1, 2, 3, 4, 5].map(backer))
    render(<ProfileCards userId="u1" />)
    await screen.findByText('Iglesia 5')
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
    await open('Referencias')
    expect(screen.queryByRole('button', { name: 'Agregar referencia' })).not.toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Eliminar' })[0])
    expect(svc.deleteBacker).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, eliminar' }))
    expect(svc.deleteBacker).toHaveBeenCalledWith('b1')
  })

  it('shows the verification states', async () => {
    svc.getVerificationStates.mockResolvedValue({ testimony: 'verified', spiritual_skills: 'outdated' })
    render(<ProfileCards userId="u1" />)
    const region = await screen.findByRole('region', { name: 'Estado de validación' })
    expect(await within(region).findByText('Validado')).toBeInTheDocument()
    expect(within(region).getByText('Pendiente de nueva validación')).toBeInTheDocument()
    expect(within(region).queryByRole('button')).not.toBeInTheDocument()
  })

  it('adds who sends the person', async () => {
    render(<ProfileCards userId="u1" />)
    await open('Quién envía')
    const form = await card('Quién te envía')
    await userEvent.type(form.getByRole('textbox', { name: 'Nombre' }), 'Casa')
    await userEvent.type(form.getByRole('textbox', { name: 'Persona de contacto' }), 'Luis')
    await userEvent.type(form.getByRole('textbox', { name: 'Teléfono' }), '555')
    await save(form)
    expect(svc.addSender).toHaveBeenCalledWith('u1', { kind: 'church', name: 'Casa', contactName: 'Luis', phone: '555', email: '' })
  })

  it('is read only for who may not edit', async () => {
    svc.canEditProfile.mockResolvedValue(false)
    svc.listBackers.mockResolvedValue([backer(1)])
    render(<ProfileCards userId="u1" />)
    await screen.findByText('Iglesia 1')
    expect(screen.getByText(/Solo lectura/)).toBeInTheDocument()
    expect(await screen.findByText('Antes')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('lets a validator verify what was read, and remove it after confirming', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(VALIDATOR)
    svc.canEditProfile.mockResolvedValue(false)
    svc.getVerificationStates.mockResolvedValue({ testimony: 'none', spiritual_skills: 'verified' })
    render(<ProfileCards userId="u1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Validar: Testimonio' }))
    expect(svc.verifyProfile).toHaveBeenCalledWith('u1', 'testimony', true, DATES.testimony)
    await waitFor(() => expect(svc.getVerificationStates).toHaveBeenCalledTimes(2))

    await userEvent.click(screen.getByRole('button', { name: 'Quitar validación' }))
    expect(svc.verifyProfile).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Sí, quitar' }))
    expect(svc.verifyProfile).toHaveBeenLastCalledWith('u1', 'spiritual_skills', false, null)
  })

  it('reads everything again when the content changed meanwhile', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(VALIDATOR)
    svc.verifyProfile.mockRejectedValue(new ContentChangedError('cambió'))
    render(<ProfileCards userId="u1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Validar: Testimonio' }))
    await waitFor(() => expect(svc.getProfileDetails.mock.calls.length).toBeGreaterThan(1))
    expect(svc.getContentDates).toHaveBeenCalledTimes(2)
  })

  it('offers no buttons on the own profile', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(ADMIN)
    render(<ProfileCards userId={ADMIN.userId!} />)
    const region = await screen.findByRole('region', { name: 'Estado de validación' })
    await within(region).findAllByText('Sin validar')
    expect(within(region).queryByRole('button')).not.toBeInTheDocument()
    expect(svc.getContentDates).not.toHaveBeenCalled()
  })

  it('shows a validator what changed since the last verification', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(VALIDATOR)
    const teach = { id: 's1', nameEs: 'Enseñar', nameEn: 'Teaching' }
    const preach = { id: 's2', nameEs: 'Predicar', nameEn: 'Preaching' }
    getProfileReview.mockResolvedValue({
      pending: { testimony: true, spiritual_skills: true },
      testimony: { verifiedAt: '2026-11-12T10:00:00Z', before: 'Creí en 2019', now: 'Creí en 2018' },
      spiritualSkills: { verifiedAt: '2026-11-12T10:00:00Z', before: [preach], now: [teach] },
    })
    render(<ProfileCards userId="u1" />)
    const changes = within(await screen.findByRole('region', { name: 'Cambios por revisar' }))
    const testimony = within(changes.getByRole('group', { name: 'Testimonio' }))
    expect(testimony.getByText(/Cambió desde la validación del 12 de noviembre/)).toBeInTheDocument()
    expect(testimony.getByText('2019').closest('del')).not.toBeNull()
    expect(testimony.getByText('2018').closest('ins')).not.toBeNull()
    expect(changes.getByText('Predicar').closest('del')).not.toBeNull()
    expect(changes.getByText('Enseñar').closest('ins')).not.toBeNull()
    expect(screen.getAllByText('Por revisar')).toHaveLength(2)

    await userEvent.click(testimony.getByRole('button', { name: 'Texto actual' }))
    expect(testimony.getByText('Creí en 2018')).toBeInTheDocument()
    expect(testimony.queryByText('2019')).not.toBeInTheDocument()
  })

  it('asks the owner and the validator for references in their own words', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
    const { unmount } = render(<ProfileCards userId={SUBSCRIBER.userId!} />)
    expect(await screen.findByText(/confirmar lo que dices en tu ficha/)).toBeInTheDocument()
    expect(getProfileReview).not.toHaveBeenCalled()
    unmount()
    render(<ProfileCards userId="u1" />)
    expect(await screen.findByText('Contactos que pueden confirmar lo que dice esta ficha.')).toBeInTheDocument()
  })

  const location = async () => within(await screen.findByRole('region', { name: 'Ubicación actual' }))

  it('asks for the pin with the point, the place and the languages', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
    render(<ProfileCards userId={SUBSCRIBER.userId!} />)
    await open('Ubicación actual')
    const region = await location()
    const send = await region.findByRole('button', { name: 'Enviar para autorizar' })
    expect(region.queryByLabelText('Tipo')).not.toBeInTheDocument()
    await userEvent.click(send)
    expect(region.getByRole('alert')).toHaveTextContent('Marca tu ubicación')
    await userEvent.click(region.getByRole('button', { name: /^mapa/ }))
    await userEvent.type(region.getByLabelText('País'), 'mexico')
    await userEvent.tab()
    await userEvent.click(send)
    expect(pinSvc.submitProfilePin).toHaveBeenCalledWith(
      'sub-1',
      { lat: 19.4, lng: -99.1, country: 'México', region: '', city: '', languages: [] },
      { upload: undefined, keep: null },
    )
    expect(await region.findByRole('status')).toHaveTextContent('Solicitud enviada')
    await waitFor(() => expect(pinSvc.getProfileLocation).toHaveBeenCalledTimes(2))
  })

  it('shows where the pin stands, and saves the opt-in at once', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
    const request = { id: 'r1', userId: 'sub-1', title: 'Ana', kind: 'person', lat: 1, lng: 2, country: 'México', region: '', city: '', languages: ['es'], status: 'pending', createdAt: 'x' }
    pinSvc.getProfileLocation.mockResolvedValue({ authorized: true, visible: false, showOnMap: false, request })
    render(<ProfileCards userId={SUBSCRIBER.userId!} />)
    const region = await location()
    expect(await region.findByText('Pin autorizado, pero oculto.')).toBeInTheDocument()
    expect(region.getByText(/Solicitud pendiente/)).toBeInTheDocument()
    expect(region.getByRole('checkbox', { name: 'Aparecer en el mapa' })).toBeDisabled()
    await open('Ubicación actual')
    expect(region.getByRole('button', { name: 'mapa 1,2' })).toBeInTheDocument()
    await userEvent.click(region.getByRole('checkbox', { name: 'Aparecer en el mapa' }))
    expect(pinSvc.setShowOnMap).toHaveBeenCalledWith('sub-1', true)
    await waitFor(() => expect(region.getByRole('checkbox', { name: 'Aparecer en el mapa' })).toBeChecked())
  })

  it('describes a pin of someone else in the third person', async () => {
    pinSvc.getProfileLocation.mockResolvedValue({ ...NO_PIN, authorized: true, visible: true })
    render(<ProfileCards userId="u1" />)
    expect(await screen.findByText('El pin está visible en el mapa.')).toBeInTheDocument()
  })

  it('offers no pin request to who may only read', async () => {
    svc.canEditProfile.mockResolvedValue(false)
    render(<ProfileCards userId="u1" />)
    const region = await location()
    expect(await region.findByText('Aún no hay un pin publicado.')).toBeInTheDocument()
    // Someone else's box is not shown to who cannot tick it.
    expect(region.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(region.queryByRole('button')).not.toBeInTheDocument()
  })

  it('sends a new photo, keeps the one already sent, or removes it', async () => {
    vi.mocked(getAuthSnapshot).mockReturnValue(SUBSCRIBER)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const request = { id: 'r1', userId: 'sub-1', title: 'Ana', kind: 'person', lat: 1, lng: 2, country: 'México', region: '', city: '', languages: [], imagePath: 'sub-1/a.webp', status: 'approved', createdAt: 'x' }
    pinSvc.getProfileLocation.mockResolvedValue({ authorized: true, visible: true, showOnMap: true, request })
    render(<ProfileCards userId={SUBSCRIBER.userId!} />)
    await open('Ubicación actual')
    const region = await location()
    const send = await region.findByRole('button', { name: 'Enviar para autorizar' })
    expect(region.getByText('foto sub-1/a.webp')).toBeInTheDocument()
    await userEvent.click(send)
    expect(pinSvc.submitProfilePin).toHaveBeenLastCalledWith('sub-1', expect.anything(), { upload: undefined, keep: 'sub-1/a.webp' })

    const file = new File(['x'], 'b.png', { type: 'image/png' })
    await userEvent.upload(region.getByLabelText(/^Foto/), file)
    await userEvent.click(send)
    expect(pinSvc.submitProfilePin).toHaveBeenLastCalledWith('sub-1', expect.anything(), { upload: { uploaderId: 'sub-1', file }, keep: 'sub-1/a.webp' })

    await userEvent.click(await region.findByRole('button', { name: 'Quitar foto' }))
    await userEvent.click(send)
    expect(pinSvc.submitProfilePin).toHaveBeenLastCalledWith('sub-1', expect.anything(), { upload: undefined, keep: null })
  })
})
