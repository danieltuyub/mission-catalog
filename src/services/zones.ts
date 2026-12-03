import { currentLanguage, tError } from '../i18n'
import { supabase } from './supabaseClient'

export interface Zone {
  id: string
  nameEs: string
  nameEn: string
  active: boolean
  /** ISO codes. */
  countries: string[]
}

export interface Country {
  code: string
  nameEs: string
  nameEn: string
  continent: string
}

export const zoneName = (z: Pick<Zone, 'nameEs' | 'nameEn'>) => (currentLanguage() === 'en' ? z.nameEn : z.nameEs)
export const countryName = (c: Country) => (currentLanguage() === 'en' ? c.nameEn : c.nameEs)

interface ZoneRow {
  id: string
  name_es: string
  name_en: string
  active: boolean
  zone_countries: { country_code: string }[]
}

export async function listZones(): Promise<Zone[]> {
  const { data, error } = await supabase.from('zones').select('id, name_es, name_en, active, zone_countries(country_code)').order('name_es')
  if (error) throw new Error(tError('loadZones'))
  return (data as ZoneRow[]).map((z) => ({
    id: z.id,
    nameEs: z.name_es,
    nameEn: z.name_en,
    active: z.active,
    countries: z.zone_countries.map((c) => c.country_code),
  }))
}

export async function listCountries(): Promise<Country[]> {
  const { data, error } = await supabase.from('countries').select('code, name_es, name_en, continent').order('name_es')
  if (error) throw new Error(tError('loadZones'))
  return (data as { code: string; name_es: string; name_en: string; continent: string }[]).map((c) => ({
    code: c.code,
    nameEs: c.name_es,
    nameEn: c.name_en,
    continent: c.continent,
  }))
}

export interface ZoneInput {
  /** Null creates a zone. */
  id: string | null
  nameEs: string
  nameEn: string
  active: boolean
  countries: string[]
}

/** Creates or edits a zone, with its countries as a whole (admins only). */
export async function saveZone(input: ZoneInput): Promise<void> {
  const { error } = await supabase.rpc('admin_save_zone', {
    zone_id: input.id,
    zone_name_es: input.nameEs.trim(),
    zone_name_en: input.nameEn.trim(),
    is_active: input.active,
    country_codes: input.countries,
  })
  if (!error) return
  if (error.code === '23505') throw new Error(tError('zoneNameTaken'))
  throw new Error(tError('actionFailed'))
}

export async function deleteZone(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_zone', { zone_id: id })
  if (!error) return
  if (error.message.includes('zone_in_use')) throw new Error(tError('zoneInUse'))
  throw new Error(tError('actionFailed'))
}

/** The active zones this user holds a role in, once each. */
export async function listMyZones(userId: string): Promise<Pick<Zone, 'id' | 'nameEs' | 'nameEn'>[]> {
  const { data, error } = await supabase.from('user_role_zones').select('zones!inner(id, name_es, name_en, active)').eq('user_id', userId)
  if (error) throw new Error(tError('loadZones'))
  const rows = data as unknown as { zones: Omit<ZoneRow, 'zone_countries'> }[]
  const zones = new Map(rows.filter((r) => r.zones.active).map((r) => [r.zones.id, r.zones]))
  return [...zones.values()].map((z) => ({ id: z.id, nameEs: z.name_es, nameEn: z.name_en }))
}

/** Zone ids per role of one user. */
export type RoleZones = Record<string, string[]>

/** Where every user holds each role (admins only: others read their own). */
export async function listUserZones(): Promise<Map<string, RoleZones>> {
  const { data, error } = await supabase.from('user_role_zones').select('user_id, role, zone_id')
  if (error) throw new Error(tError('loadZones'))
  const byUser = new Map<string, RoleZones>()
  for (const { user_id, role, zone_id } of data as { user_id: string; role: string; zone_id: string }[]) {
    const roles = byUser.get(user_id) ?? {}
    roles[role] = [...(roles[role] ?? []), zone_id]
    byUser.set(user_id, roles)
  }
  return byUser
}

/** Gives the role (if not held) limited to these zones, in one step. No zones: everywhere, or nothing if it requires them. */
export async function setRoleZones(userId: string, role: string, zoneIds: string[]): Promise<void> {
  const { error } = await supabase.rpc('admin_set_role_zones', { target: userId, role_id: role, zone_ids: zoneIds })
  if (!error) return
  if (error.message.includes('own_role')) throw new Error(tError('ownRole'))
  if (error.message.includes('role_not_scopable')) throw new Error(tError('roleNotScopable'))
  throw new Error(tError('actionFailed'))
}
