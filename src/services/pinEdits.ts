import { tError } from '../i18n'
import type { OwnPin, Pin, PinKind, PinRequest } from '../types'
import { publishRequestImage, removeRequestImage, uploadRequestImage, type PinEdits } from './pinRequests'
import { removePinImage } from './pinService'
import { supabase } from './supabaseClient'

/** What the owner proposes: the whole pin as it should be (the place is chosen once, on the map). */
export type PinEditInput = Pick<Pin, 'title' | 'description' | 'country' | 'region' | 'city' | 'languages'> & { kind: PinKind }

interface Failure {
  code?: string
  message: string
}

const has = (e: Failure, text: string) => e.message.includes(text)

function submitError(e: Failure): Error {
  if (has(e, 'no_changes')) return new Error(tError('noChanges'))
  if (e.code === '42501') return new Error(tError('pinEditDenied'))
  return new Error(tError('sendRequestFailed'))
}

function reviewError(e: Failure): Error {
  if (has(e, 'outside_zone')) return new Error(tError('outsideZone'))
  if (has(e, 'already_reviewed') || has(e, 'content_changed')) return new Error(tError('alreadyReviewed'))
  return new Error(tError('reviewFailed'))
}

type Row = Omit<OwnPin, 'description'> & { description: string | null }

/** The pins the user owns, newest first, each with the change waiting for review. */
export async function listMyPins(): Promise<OwnPin[]> {
  const { data, error } = await supabase.rpc('my_pins')
  if (error) throw new Error(tError('loadMyPins'))
  return (data as Row[]).map((p) => ({ ...p, description: p.description ?? '' }))
}

/**
 * Proposes changes to a pin of the user. A proposal already waiting is replaced, and so is its photo. The pin
 * stays as it is until an admin approves. Errors carry a message ready to show.
 */
export async function submitPinEdit(
  userId: string,
  pin: OwnPin,
  input: PinEditInput,
  image?: File,
  removeImage = false,
): Promise<void> {
  let imagePath: string | undefined
  if (image) {
    try {
      imagePath = await uploadRequestImage(userId, image)
    } catch {
      throw new Error(tError('uploadFailed'))
    }
  }
  const { error } = await supabase.rpc('submit_pin_edit', {
    p_pin: pin.id,
    p_title: input.title,
    p_description: input.description,
    p_country: input.country,
    p_region: input.region,
    p_city: input.city,
    p_kind: input.kind,
    p_languages: input.languages,
    p_image: imagePath ?? null,
    p_remove_image: !imagePath && removeImage,
  })
  if (error) {
    // Don't leave an orphan file behind.
    if (imagePath) removeRequestImage(imagePath)
    throw submitError(error)
  }
  if (pin.pending?.image_path) removeRequestImage(pin.pending.image_path)
}

/**
 * Applies the change to the pin, with what the reviewer settled on (the owner's by default). A new photo goes to the
 * public bucket first; the one it replaces is deleted afterwards (best effort: that takes `pins.write`).
 */
export async function approvePinEdit(request: PinRequest, edits: PinEdits): Promise<void> {
  let photo: string | undefined
  if (request.image_path) {
    try {
      photo = await publishRequestImage(request.image_path)
    } catch {
      throw new Error(tError('publishFailed'))
    }
  }
  const { data, error } = await supabase.rpc('review_pin_edit', {
    request_id: request.id,
    approve: true,
    seen_at: request.created_at,
    p_country: edits.country,
    p_region: edits.region,
    p_city: edits.city,
    p_kind: edits.kind,
    p_languages: edits.languages,
    p_photo: photo ?? null,
  })
  if (error) {
    if (photo) void removePinImage(photo).catch(() => {})
    throw reviewError(error)
  }
  if (typeof data === 'string') void removePinImage(data).catch(() => {})
}

export async function rejectPinEdit(request: PinRequest): Promise<void> {
  const { error } = await supabase.rpc('review_pin_edit', { request_id: request.id, approve: false, seen_at: request.created_at })
  if (error) throw reviewError(error)
}
