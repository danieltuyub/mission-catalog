export type PinKind = 'person' | 'family' | 'house_church' | 'church'

export type PinStatus = 'available' | 'paused' | 'unavailable'

export interface Pin {
  id: string
  title: string
  description: string
  /** Approximate: the real place is up to 2.4 km away and private (see `pin_location_privacy`). */
  lat: number
  lng: number
  created_at: string
  image_path: string | null
  /** Where it is; empty when not known yet. */
  country: string
  /** ISO code derived by the database from `country`; null when it matches none. */
  country_code?: string | null
  region: string
  city: string
  /** ISO 639 codes, at most 5. */
  languages: string[]
  /** Null for pins from before the type existed. */
  kind: PinKind | null
  /** Absent means `available`. */
  status?: PinStatus
}

export type PinRequestStatus = 'pending' | 'approved' | 'rejected'

/** A pin proposed by a subscriber or creator, waiting for an admin. */
export interface PinRequest {
  id: string
  requested_by: string
  title: string
  description: string
  lat: number
  lng: number
  /** Path in the private `pin-request-images` bucket. */
  image_path: string | null
  country: string
  country_code?: string | null
  region: string
  city: string
  languages: string[]
  kind: PinKind | null
  status: PinRequestStatus
  created_at: string
  /** Set when it proposes changes to this pin instead of a new one. */
  pin_id: string | null
  /** With changes to a pin and no new photo: the pin loses the one it has. */
  remove_image: boolean
}

/** A pin of the signed-in user, with its exact place (theirs to know) and the change waiting for review, if any. */
export interface OwnPin extends Pin {
  pending: PinRequest | null
}
