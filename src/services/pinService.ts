import type { Pin } from '../types'
import { tError } from '../i18n'
import { compressImage } from './imageUtils'
import { supabase } from './supabaseClient'

export type NewPin = Pick<Pin, 'title' | 'lat' | 'lng'> &
  Partial<Pick<Pin, 'description' | 'image_path' | 'country' | 'region' | 'city' | 'languages' | 'kind'>>

const TABLE = 'pins'
/** The exact place is private (it is not readable): never `select *` on this table. */
export const PIN_COLUMNS = 'id, title, description, lat, lng, created_at, image_path, country, country_code, region, city, languages, kind, status'
const BUCKET = 'pin-images'

/** Compress and upload an image; returns its storage path. */
export async function uploadPinImage(file: File): Promise<string> {
  const blob = await compressImage(file)
  const path = `${crypto.randomUUID()}.webp`
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: 'image/webp',
    cacheControl: '31536000',
  })
  if (error) throw error
  return path
}

export async function removePinImage(path: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([path])
}

export function pinImageUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

/** `pin_hidden` has a row only for hidden pins, and only for who is told: the rest never read those pins. */
export const LIST_COLUMNS = `${PIN_COLUMNS}, pin_hidden(pin_id)`

/** The pins of the map. `withHidden` keeps the hidden ones the viewer manages (for administration). */
export async function getPins({ withHidden = false } = {}): Promise<Pin[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select(LIST_COLUMNS)
    .order('created_at', { ascending: false })

  if (error) throw error
  const rows = data as unknown as (Pin & { pin_hidden?: unknown })[]
  return rows
    .filter(({ pin_hidden: mark }) => withHidden || !(Array.isArray(mark) ? mark.length : mark))
    .map(({ pin_hidden: _mark, ...pin }) => pin)
}

export type PinPatch = Partial<Pick<Pin, 'title' | 'description' | 'image_path' | 'country' | 'region' | 'city' | 'languages' | 'kind'>>

/** Row level security refused: for whoever got this far, the country is outside their zones. */
const writeError = (error: { code?: string }) => (error.code === '42501' ? new Error(tError('outsideZone')) : error)

export async function updatePin(id: string, patch: PinPatch): Promise<Pin> {
  const { data, error } = await supabase.from(TABLE).update(patch).eq('id', id).select(PIN_COLUMNS).single()
  if (error) throw writeError(error)
  return data as Pin
}

export async function createPin(pin: NewPin): Promise<Pin> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert(pin)
    .select(PIN_COLUMNS)
    .single()

  if (error) throw writeError(error)
  return data as Pin
}

/** Removes the pin and, when it has one, its photo. */
export async function deletePin(pin: Pick<Pin, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('id', pin.id)
  if (error) throw error
  if (pin.image_path) void removePinImage(pin.image_path).catch(() => {})
}
