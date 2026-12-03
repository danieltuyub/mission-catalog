import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))
vi.mock('./supabaseClient', () => ({ supabase: db }))

import { addBacker, addSender, canEditProfile, getVerificationStates, setUserSkills, updateProfileDetails } from './profileDetails'

/** A query builder: every method chains, and awaiting it gives `result`. */
function query(result: object) {
  const builder: Record<string, ReturnType<typeof vi.fn>> & { then?: unknown } = {}
  for (const name of ['select', 'eq', 'order', 'update', 'insert', 'delete']) builder[name] = vi.fn(() => builder)
  builder.then = (resolve: (value: object) => unknown) => Promise.resolve(result).then(resolve)
  db.from.mockReturnValue(builder)
  return builder
}

beforeEach(() => {
  db.from.mockReset()
  db.rpc.mockReset()
})

describe('profileDetails', () => {
  it('writes only the fields given, with their column names', async () => {
    const builder = query({ data: [{ user_id: 'u1' }], error: null })
    await updateProfileDetails('u1', { homeCountry: 'México' })
    expect(db.from).toHaveBeenCalledWith('profile_details')
    expect(JSON.parse(JSON.stringify(builder.update.mock.calls[0][0]))).toEqual({ home_country: 'México' })
  })

  it('writes nothing when nothing changed', async () => {
    await updateProfileDetails('u1', {})
    expect(db.from).not.toHaveBeenCalled()
  })

  it('fails when the update touches no row', async () => {
    query({ data: [], error: null })
    await expect(updateProfileDetails('u1', { testimony: 'x' })).rejects.toThrow('No tienes permiso para editar esta ficha.')
  })

  it('trims a new backer', async () => {
    const builder = query({ error: null })
    await addBacker('u1', { kind: 'church', name: ' Casa ', phone: ' 123 ', email: ' ' })
    expect(builder.insert).toHaveBeenCalledWith({ user_id: 'u1', kind: 'church', name: 'Casa', phone: '123', email: '' })
  })

  it('trims a new sender, with its column names', async () => {
    const builder = query({ error: null })
    await addSender('u1', { kind: 'church', name: ' Casa ', contactName: ' Luis ', phone: ' 123 ', email: '' })
    expect(db.from).toHaveBeenCalledWith('profile_senders')
    expect(builder.insert).toHaveBeenCalledWith({ user_id: 'u1', kind: 'church', name: 'Casa', contact_name: 'Luis', phone: '123', email: '' })
  })

  it('explains the backer limit', async () => {
    query({ error: { code: 'P0001', message: 'too_many_backers' } })
    await expect(addBacker('u1', { kind: 'church', name: 'Casa', phone: '1', email: '' })).rejects.toThrow('máximo de referencias')
  })

  it('saves skills through the function and explains a refusal', async () => {
    db.rpc.mockResolvedValue({ error: null })
    await setUserSkills('u1', 'manual', ['s1'])
    expect(db.rpc).toHaveBeenCalledWith('set_user_skills', { target: 'u1', category: 'manual', ids: ['s1'] })
    db.rpc.mockResolvedValue({ error: { code: '42501', message: 'forbidden' } })
    await expect(setUserSkills('u1', 'manual', [])).rejects.toThrow('No tienes permiso')
  })

  it('asks the database who may edit', async () => {
    db.rpc.mockResolvedValue({ data: false, error: null })
    await expect(canEditProfile('u1')).resolves.toBe(false)
    expect(db.rpc).toHaveBeenCalledWith('can_edit_profile', { target: 'u1' })
  })

  it('tells apart verified, outdated and never verified', async () => {
    query({
      data: [
        { subject: 'testimony', invalidated_at: '2026-01-01' },
        { subject: 'testimony', invalidated_at: null },
        { subject: 'spiritual_skills', invalidated_at: '2026-01-01' },
      ],
      error: null,
    })
    await expect(getVerificationStates('u1')).resolves.toEqual({ testimony: 'verified', spiritual_skills: 'outdated' })
    query({ data: [], error: null })
    await expect(getVerificationStates('u1')).resolves.toEqual({ testimony: 'none', spiritual_skills: 'none' })
  })
})
