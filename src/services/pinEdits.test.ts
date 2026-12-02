import { beforeEach, describe, expect, it, vi } from 'vitest'

const sb = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  publish: vi.fn(),
  removeRequest: vi.fn(),
  removePin: vi.fn(),
}))

vi.mock('./supabaseClient', () => ({ supabase: { rpc: sb.rpc } }))
vi.mock('./pinRequests', () => ({
  uploadRequestImage: sb.upload,
  publishRequestImage: sb.publish,
  removeRequestImage: sb.removeRequest,
}))
vi.mock('./pinService', () => ({ removePinImage: sb.removePin }))

import type { OwnPin, PinRequest } from '../types'
import { approvePinEdit, listMyPins, rejectPinEdit, submitPinEdit } from './pinEdits'

const pin = { id: 'p1', title: 'Casa', description: null, pending: null } as unknown as OwnPin
const input = { title: 'Casa nueva', description: 'Hola', country: 'México', region: 'Yucatán', city: 'Mérida', kind: 'family' as const, languages: ['es'] }
const request = { id: 'r1', pin_id: 'p1', image_path: null, created_at: '2026-12-02T10:00:00.123456+00:00' } as PinRequest
const edits = { country: 'México', region: 'Jalisco', city: '', kind: 'church' as const, languages: ['es', 'qu'] }

beforeEach(() => {
  Object.values(sb).forEach((fn) => fn.mockReset())
  sb.rpc.mockResolvedValue({ data: null, error: null })
  sb.upload.mockResolvedValue('u1/new.webp')
  sb.publish.mockResolvedValue('public.webp')
  sb.removePin.mockResolvedValue(undefined)
})

describe('listMyPins', () => {
  it('asks the database and gives an empty description for an old pin', async () => {
    sb.rpc.mockResolvedValue({ data: [{ id: 'p1', title: 'Casa', description: null, pending: null }], error: null })
    await expect(listMyPins()).resolves.toEqual([{ id: 'p1', title: 'Casa', description: '', pending: null }])
    expect(sb.rpc).toHaveBeenCalledWith('my_pins')
  })

  it('says it could not load', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    await expect(listMyPins()).rejects.toThrow('No se pudieron cargar tus pines')
  })
})

describe('submitPinEdit', () => {
  it('sends the whole pin as it should be, with no photo change', async () => {
    await submitPinEdit('u1', pin, input)
    expect(sb.upload).not.toHaveBeenCalled()
    expect(sb.rpc).toHaveBeenCalledWith('submit_pin_edit', {
      p_pin: 'p1',
      p_title: 'Casa nueva',
      p_description: 'Hola',
      p_country: 'México',
      p_region: 'Yucatán',
      p_city: 'Mérida',
      p_kind: 'family',
      p_languages: ['es'],
      p_image: null,
      p_remove_image: false,
    })
  })

  it('uploads a new photo to the user’s folder and drops the one of the proposal it replaces', async () => {
    const waiting = { ...pin, pending: { image_path: 'u1/old.webp' } } as OwnPin
    await submitPinEdit('u1', waiting, input, new File(['x'], 'a.png'))
    expect(sb.upload).toHaveBeenCalledWith('u1', expect.any(File))
    expect(sb.rpc).toHaveBeenCalledWith('submit_pin_edit', expect.objectContaining({ p_image: 'u1/new.webp', p_remove_image: false }))
    expect(sb.removeRequest).toHaveBeenCalledWith('u1/old.webp')
  })

  it('asks to remove the photo only when there is no new one', async () => {
    await submitPinEdit('u1', pin, input, undefined, true)
    expect(sb.rpc).toHaveBeenCalledWith('submit_pin_edit', expect.objectContaining({ p_image: null, p_remove_image: true }))
  })

  it('removes the uploaded photo when the proposal is refused, and says why', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { code: 'P0001', message: 'no_changes' } })
    await expect(submitPinEdit('u1', pin, input, new File(['x'], 'a.png'))).rejects.toThrow('No hay cambios que enviar')
    expect(sb.removeRequest).toHaveBeenCalledWith('u1/new.webp')
  })

  it('explains a refusal of permission', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'forbidden' } })
    await expect(submitPinEdit('u1', pin, input)).rejects.toThrow('No puedes proponer cambios')
  })

  it('fails with a friendly message when the photo cannot be uploaded', async () => {
    sb.upload.mockRejectedValue(new Error('x'))
    await expect(submitPinEdit('u1', pin, input, new File(['x'], 'a.png'))).rejects.toThrow('No se pudo subir la imagen')
    expect(sb.rpc).not.toHaveBeenCalled()
  })
})

describe('approvePinEdit', () => {
  it('applies it with what the reviewer settled, as the proposal was read', async () => {
    await approvePinEdit(request, edits)
    expect(sb.publish).not.toHaveBeenCalled()
    expect(sb.rpc).toHaveBeenCalledWith('review_pin_edit', {
      request_id: 'r1',
      approve: true,
      seen_at: '2026-12-02T10:00:00.123456+00:00',
      p_country: 'México',
      p_region: 'Jalisco',
      p_city: '',
      p_kind: 'church',
      p_languages: ['es', 'qu'],
      p_photo: null,
    })
  })

  it('publishes the new photo first and deletes the one the pin no longer uses', async () => {
    sb.rpc.mockResolvedValue({ data: 'before.webp', error: null })
    await approvePinEdit({ ...request, image_path: 'u1/new.webp' }, edits)
    expect(sb.publish).toHaveBeenCalledWith('u1/new.webp')
    expect(sb.rpc).toHaveBeenCalledWith('review_pin_edit', expect.objectContaining({ p_photo: 'public.webp' }))
    expect(sb.removePin).toHaveBeenCalledWith('before.webp')
  })

  it('takes the published copy back when it cannot be applied, and says it was already reviewed', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'already_reviewed' } })
    await expect(approvePinEdit({ ...request, image_path: 'u1/new.webp' }, edits)).rejects.toThrow('ya fue revisada')
    expect(sb.removePin).toHaveBeenCalledWith('public.webp')
  })

  it('fails with a friendly message when the photo cannot be published', async () => {
    sb.publish.mockRejectedValue(new Error('x'))
    await expect(approvePinEdit({ ...request, image_path: 'u1/new.webp' }, edits)).rejects.toThrow('No se pudo publicar')
    expect(sb.rpc).not.toHaveBeenCalled()
  })
})

describe('rejectPinEdit', () => {
  it('rejects through the same function', async () => {
    await rejectPinEdit(request)
    expect(sb.rpc).toHaveBeenCalledWith('review_pin_edit', { request_id: 'r1', approve: false, seen_at: '2026-12-02T10:00:00.123456+00:00' })
  })

  it('says when someone changed it meanwhile', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'content_changed' } })
    await expect(rejectPinEdit(request)).rejects.toThrow('ya fue revisada')
  })
})
