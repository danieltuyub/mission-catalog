import { tError } from '../i18n'
import { supabase } from './supabaseClient'

const TABLE = 'home_sister_sites'
const COLUMNS = 'id, name, url, description_es, description_en, active'
export const MAX_SITE_NAME = 80
export const MAX_SITE_URL = 300
export const MAX_SITE_DESCRIPTION = 200

export interface SisterSite {
  id: string
  name: string
  url: string
  descriptionEs: string
  descriptionEn: string
  active: boolean
}

export type SisterSiteInput = Omit<SisterSite, 'id' | 'active'> & { id?: string }

interface Row {
  id: string
  name: string
  url: string
  description_es: string
  description_en: string
  active: boolean
}

const toSite = (r: Row): SisterSite => ({
  id: r.id,
  name: r.name,
  url: r.url,
  descriptionEs: r.description_es,
  descriptionEn: r.description_en,
  active: r.active,
})

/** The address as it is stored; null unless it is a web address over https. */
export function siteUrl(text: string): string | null {
  try {
    const url = new URL(text.trim())
    return url.protocol === 'https:' && url.hostname.includes('.') && url.href.length <= MAX_SITE_URL ? url.href : null
  } catch {
    return null
  }
}

/** Up to three initials of the name, for its badge. */
export const siteInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((word) => word[0].toUpperCase())
    .join('')

/** In their order. Without `home.manage` only the active ones come back. */
export async function listSisterSites(): Promise<SisterSite[]> {
  const { data, error } = await supabase.from(TABLE).select(COLUMNS).order('position')
  if (error) throw new Error(tError('loadHome'))
  return (data as Row[]).map(toSite)
}

/** Adds a site (no `id`), last, or edits one. */
export async function saveSisterSite({ id, name, url, descriptionEs, descriptionEn }: SisterSiteInput): Promise<void> {
  const values = { name: name.trim(), url, description_es: descriptionEs.trim(), description_en: descriptionEn.trim() }
  const { error } = id ? await supabase.from(TABLE).update(values).eq('id', id) : await supabase.from(TABLE).insert(values)
  if (error) throw new Error(tError('saveHome'))
}

export async function setSisterSiteActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from(TABLE).update({ active }).eq('id', id)
  if (error) throw new Error(tError('saveHome'))
}

export async function deleteSisterSite(id: string): Promise<void> {
  const { error } = await supabase.from(TABLE).delete().eq('id', id)
  if (error) throw new Error(tError('saveHome'))
}

export async function orderSisterSites(ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('order_home_sister_sites', { site_ids: ids })
  if (error) throw new Error(tError('saveHome'))
}
