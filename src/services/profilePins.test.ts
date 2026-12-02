import { beforeEach, describe, expect, it, vi } from 'vitest'

const sb = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  publish: vi.fn(),
  removeRequest: vi.fn(),
  removePublic: vi.fn(),
}))
vi.mock('./supabaseClient', () => ({ supabase: { rpc: sb.rpc } }))
vi.mock('./pinRequests', () => ({
  uploadRequestImage: sb.upload,
  publishRequestImage: sb.publish,
  removeRequestImage: sb.removeRequest,
}))
vi.mock('./pinService', () => ({ removePinImage: sb.removePublic }))

import { reviewProfilePin, submitProfilePin } from './profilePins'

const point = { lat: 1, lng: 2, country: 'México', region: '', city: '', languages: [] }
const request = { id: 'r1', createdAt: 't', imagePath: 'u1/a.webp' }
const file = new File(['x'], 'a.png')

beforeEach(() => {
  sb.rpc.mockReset().mockResolvedValue({ data: null, error: null })
  sb.upload.mockReset().mockResolvedValue('u1/new.webp')
  sb.publish.mockReset().mockResolvedValue('profile/new.webp')
  sb.removeRequest.mockReset()
  sb.removePublic.mockReset().mockResolvedValue(undefined)
})

describe('submitProfilePin', () => {
  it('sends the uploaded photo, and removes it when the request is refused', async () => {
    await submitProfilePin('u1', point, { upload: { uploaderId: 'u1', file }, keep: 'u1/a.webp' })
    expect(sb.rpc).toHaveBeenLastCalledWith('submit_profile_pin', { target: 'u1', ...point, photo: 'u1/new.webp' })
    expect(sb.removeRequest).not.toHaveBeenCalled()
    sb.rpc.mockResolvedValue({ error: { message: 'first_name_required' } })
    await expect(submitProfilePin('u1', point, { upload: { uploaderId: 'u1', file }, keep: null })).rejects.toThrow('necesita un nombre')
    expect(sb.removeRequest).toHaveBeenCalledWith('u1/new.webp')
  })

  it('keeps the photo already sent', async () => {
    await submitProfilePin('u1', point, { keep: 'u1/a.webp' })
    expect(sb.upload).not.toHaveBeenCalled()
    expect(sb.rpc).toHaveBeenCalledWith('submit_profile_pin', { target: 'u1', ...point, photo: 'u1/a.webp' })
  })
})

describe('reviewProfilePin', () => {
  it('publishes the photo on approval and removes the replaced one', async () => {
    sb.rpc.mockResolvedValue({ data: 'profile/old.webp', error: null })
    await reviewProfilePin(request, true)
    expect(sb.publish).toHaveBeenCalledWith('u1/a.webp', 'profile/')
    expect(sb.rpc).toHaveBeenCalledWith('review_profile_pin', { request_id: 'r1', approve: true, seen_at: 't', photo: 'profile/new.webp' })
    expect(sb.removePublic).toHaveBeenCalledWith('profile/old.webp')
  })

  it('removes the copy when the approval is refused', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'content_changed' } })
    await expect(reviewProfilePin(request, true)).rejects.toThrow('cambió')
    expect(sb.removePublic).toHaveBeenCalledWith('profile/new.webp')
  })

  it('publishes nothing on rejection', async () => {
    await reviewProfilePin(request, false)
    expect(sb.publish).not.toHaveBeenCalled()
    expect(sb.removePublic).not.toHaveBeenCalled()
  })
})
