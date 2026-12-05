import { tError } from '../i18n'
import type { Pin, PinKind, PinRequestStatus } from '../types'
import { publishRequestImage, removeRequestImage, uploadRequestImage, IN_REACH } from './pinRequests'
import { removePinImage } from './pinService'
import { supabase } from './supabaseClient'

/** Profile pin requests share the table with the map's ones: `profile_user_id` tells them apart. */
const TABLE = 'pin_requests'
const COLUMNS = 'id, profile_user_id, title, kind, lat, lng, country, region, city, languages, image_path, status, created_at'
/** Where published profile photos live in the public bucket (the database requires it). */
const PUBLIC_FOLDER = 'profile/'
/** Requests per page in the review list. */
export const PROFILE_PIN_PAGE_SIZE = 10

export interface PinPoint {
  lat: number
  lng: number
  country: string
  region: string
  city: string
  languages: string[]
}

export interface ProfilePinRequest extends PinPoint {
  id: string
  userId: string
  title: string
  kind: PinKind | null
  status: PinRequestStatus
  /** Path in the private `pin-request-images` bucket. */
  imagePath: string | null
  /** Exactly as the database wrote it: a new submission moves it, and reviewing checks it. */
  createdAt: string
}

type Row = Omit<ProfilePinRequest, 'userId' | 'createdAt' | 'imagePath'> & {
  profile_user_id: string
  created_at: string
  image_path: string | null
}

const toRequest = ({ profile_user_id, created_at, image_path, ...rest }: Row): ProfilePinRequest => ({
  ...rest,
  userId: profile_user_id,
  createdAt: created_at,
  imagePath: image_path,
})

// --- The profile's own ------------------------------------------------------------------------

export interface ProfileLocation {
  /** The pin was approved once. */
  authorized: boolean
  /** The public sees it now, unless an administrator hid it. */
  visible: boolean
  /** Hidden by an administrator, whatever the person chose. */
  hidden?: boolean
  showOnMap: boolean
  /** The last request the signed-in user may read; null when there is none. */
  request: ProfilePinRequest | null
}

export async function getProfileLocation(userId: string): Promise<ProfileLocation> {
  const [state, details, requests] = await Promise.all([
    supabase.rpc('profile_pin_state', { target: userId }),
    supabase.from('profile_details').select('show_on_map').eq('user_id', userId).maybeSingle(),
    supabase.from(TABLE).select(COLUMNS).eq('profile_user_id', userId).order('created_at', { ascending: false }).limit(1),
  ])
  if (state.error || details.error || !details.data || requests.error) throw new Error(tError('loadProfileDetails'))
  const { authorized, visible, hidden } = state.data as { authorized: boolean; visible: boolean; hidden?: boolean }
  const last = (requests.data as Row[])[0]
  return {
    authorized,
    visible,
    ...(hidden && { hidden }),
    showOnMap: (details.data as { show_on_map: boolean }).show_on_map,
    request: last ? toRequest(last) : null,
  }
}

/**
 * Whether the profile is readable through a role or a pin review. False for who reads it only to review an
 * application: the pin stays out of their reach.
 */
export async function canReadProfilePin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('can_read_profile_by_role', { target: userId })
  if (error) throw new Error(tError('loadProfileDetails'))
  return data === true
}

export async function setShowOnMap(userId: string, show: boolean): Promise<void> {
  const { data, error } = await supabase.from('profile_details').update({ show_on_map: show }).eq('user_id', userId).select('user_id')
  if (error && error.code !== '42501') throw new Error(tError('actionFailed'))
  // An update RLS hides touches no row and reports no error.
  if (error || !data || data.length === 0) throw new Error(tError('profileDenied'))
}

export interface PinPhoto {
  /** A new file, uploaded under the signed-in user's folder. */
  upload?: { uploaderId: string; file: File }
  /** The one already sent, when there is no new file; null for none. */
  keep: string | null
}

/** Files the profile pin request, or replaces the one still waiting. */
export async function submitProfilePin(userId: string, point: PinPoint, photo: PinPhoto = { keep: null }): Promise<void> {
  let uploaded: string | undefined
  if (photo.upload) {
    try {
      uploaded = await uploadRequestImage(photo.upload.uploaderId, photo.upload.file)
    } catch {
      throw new Error(tError('uploadFailed'))
    }
  }
  const { error } = await supabase.rpc('submit_profile_pin', { target: userId, ...point, photo: uploaded ?? photo.keep })
  if (!error) return
  if (uploaded) removeRequestImage(uploaded)
  if (error.message.includes('first_name_required')) throw new Error(tError('profilePinName'))
  throw new Error(tError(error.code === '42501' ? 'profilePinDenied' : 'sendRequestFailed'))
}

// --- Review (`profiles.authorize_pin`) --------------------------------------------------------

export async function listProfilePinRequestsPage(
  filter: 'pending' | 'reviewed',
  page: number,
): Promise<{ requests: ProfilePinRequest[]; total: number }> {
  const base = supabase.from(TABLE).select(COLUMNS, { count: 'exact' }).not('profile_user_id', 'is', null).eq(IN_REACH, true)
  const from = (page - 1) * PROFILE_PIN_PAGE_SIZE
  const { data, error, count } = await (filter === 'pending' ? base.eq('status', 'pending') : base.neq('status', 'pending'))
    .order('created_at', { ascending: false })
    .range(from, from + PROFILE_PIN_PAGE_SIZE - 1)
  if (error) throw new Error(tError('loadRequests'))
  return { requests: (data as Row[]).map(toRequest), total: count ?? 0 }
}

async function count(pending: boolean): Promise<number> {
  const base = supabase.from(TABLE).select('id', { count: 'exact', head: true }).not('profile_user_id', 'is', null).eq(IN_REACH, true)
  const { count: n, error } = await (pending ? base.eq('status', 'pending') : base.neq('status', 'pending'))
  if (error) throw new Error(error.message)
  return n ?? 0
}

export const countPendingProfilePins = () => count(true)
export const countReviewedProfilePins = () => count(false)

/** Approving copies the photo to the public bucket first, and removes the one it replaces. */
export async function reviewProfilePin(
  request: Pick<ProfilePinRequest, 'id' | 'createdAt' | 'imagePath'>,
  approve: boolean,
): Promise<void> {
  let photo: string | undefined
  if (approve && request.imagePath) {
    try {
      photo = await publishRequestImage(request.imagePath, PUBLIC_FOLDER)
    } catch {
      throw new Error(tError('publishFailed'))
    }
  }
  const { data, error } = await supabase.rpc('review_profile_pin', {
    request_id: request.id,
    approve,
    seen_at: request.createdAt,
    photo: photo ?? null,
  })
  if (!error) {
    if (typeof data === 'string') void removePinImage(data).catch(() => {})
    return
  }
  if (photo) void removePinImage(photo).catch(() => {})
  if (error.message.includes('already_reviewed')) throw new Error(tError('alreadyReviewed'))
  if (error.message.includes('content_changed')) throw new Error(tError('profilePinChanged'))
  if (error.message.includes('own_pin')) throw new Error(tError('profilePinOwn'))
  if (error.message.includes('outside_zone')) throw new Error(tError('outsideZone'))
  throw new Error(tError('reviewFailed'))
}

// --- Published (`pins.write`) -----------------------------------------------------------------

export interface ProfilePin {
  userId: string
  pin: Pin
  visible: boolean
}

type PinRow = Omit<Pin, 'id' | 'created_at'> & { pin_id: string; user_id: string; visible: boolean }

/** Every profile pin, hidden ones included (`pins.write` or `profiles.authorize_pin`). */
export async function listProfilePins(): Promise<ProfilePin[]> {
  const { data, error } = await supabase.rpc('admin_profile_pins')
  if (error) throw new Error(tError('loadPins'))
  return (data as PinRow[]).map((r) => ({
    userId: r.user_id,
    visible: r.visible,
    pin: {
      id: r.pin_id,
      title: r.title,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      country: r.country,
      region: r.region,
      city: r.city,
      languages: r.languages,
      kind: r.kind,
      image_path: r.image_path,
      status: r.status,
      created_at: '',
    },
  }))
}

/** The only way to delete one: a plain delete does not reach a hidden pin. Its photo goes too. */
export async function deleteProfilePin(pin: Pick<Pin, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_profile_pin', { p_pin: pin.id })
  if (error) throw new Error(tError('actionFailed'))
  if (pin.image_path) void removePinImage(pin.image_path).catch(() => {})
}
