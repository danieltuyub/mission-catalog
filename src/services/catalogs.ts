import { tError } from '../i18n'
import type { SkillCategory } from './profileDetails'
import { supabase } from './supabaseClient'

export const CATALOG_KINDS = ['area', 'manual', 'spiritual', 'training'] as const
/** A skill category, the areas that group the `manual` one, or the trainings. */
export type CatalogKind = SkillCategory | 'area' | 'training'

export const MAX_SKILL_NAME = 100
export const MAX_TRAINING_NAME = 150

export interface CatalogItem {
  id: string
  nameEs: string
  /** Trainings have a single name: both hold it. */
  nameEn: string
  active: boolean
  position: number
  /** `manual` skills only; their position counts within the area. */
  areaId?: string
}

export type Catalogs = Record<CatalogKind, CatalogItem[]>

/** What the form of an entry writes. */
export interface CatalogValues {
  nameEs: string
  nameEn: string
  /** `manual` skills only. */
  areaId?: string
  /** Given when the entry moves to another area. */
  position?: number
}

interface Row {
  id: string
  active: boolean
  position: number
}
type AreaRow = Row & { name_es: string; name_en: string }
type SkillRow = AreaRow & { category: SkillCategory; area_id: string | null }
type TrainingRow = Row & { name: string }

const TABLES: Record<CatalogKind, string> = { area: 'skill_areas', manual: 'skills', spiritual: 'skills', training: 'trainings' }

const columnsOf = (kind: CatalogKind, { nameEs, nameEn, areaId, position }: CatalogValues): Record<string, unknown> => ({
  ...(kind === 'training' ? { name: nameEs.trim() } : { name_es: nameEs.trim(), name_en: nameEn.trim() }),
  ...(areaId !== undefined && { area_id: areaId }),
  ...(position !== undefined && { position }),
})

function writeError(error: { code?: string }): Error {
  return new Error(tError(error.code === '23505' ? 'duplicateName' : 'actionFailed'))
}

/** Every entry, inactive ones included, in the order the profile cards list them. */
export async function listCatalogs(): Promise<Catalogs> {
  const [areas, skills, trainings] = await Promise.all([
    supabase.from('skill_areas').select('id, name_es, name_en, active, position').order('position').order('name_es'),
    supabase.from('skills').select('id, category, area_id, name_es, name_en, active, position').order('position').order('name_es'),
    supabase.from('trainings').select('id, name, active, position').order('position').order('name'),
  ])
  if (areas.error || skills.error || trainings.error) throw new Error(tError('loadCatalogs'))
  const named = (r: AreaRow): CatalogItem => ({ id: r.id, nameEs: r.name_es, nameEn: r.name_en, active: r.active, position: r.position })
  const ofCategory = (category: SkillCategory) =>
    (skills.data as SkillRow[])
      .filter((s) => s.category === category)
      .map((s) => ({ ...named(s), ...(s.area_id && { areaId: s.area_id }) }))
  return {
    area: (areas.data as AreaRow[]).map(named),
    manual: ofCategory('manual'),
    spiritual: ofCategory('spiritual'),
    training: (trainings.data as TrainingRow[]).map((t) => ({
      id: t.id,
      nameEs: t.name,
      nameEn: t.name,
      active: t.active,
      position: t.position,
    })),
  }
}

export async function addCatalogItem(kind: CatalogKind, values: CatalogValues, position: number): Promise<void> {
  const row = columnsOf(kind, { ...values, position })
  if (kind === 'manual' || kind === 'spiritual') row.category = kind
  const { error } = await supabase.from(TABLES[kind]).insert(row)
  if (error) throw writeError(error)
}

/** An update that RLS hides touches no row and reports no error. */
async function update(kind: CatalogKind, id: string, changes: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabase.from(TABLES[kind]).update(changes).eq('id', id).select('id')
  if (error) throw writeError(error)
  if (!data || data.length === 0) throw new Error(tError('actionFailed'))
}

export const editCatalogItem = (kind: CatalogKind, id: string, values: CatalogValues) => update(kind, id, columnsOf(kind, values))

export const setCatalogItemActive = (kind: CatalogKind, id: string, active: boolean) => update(kind, id, { active })

/** Only an entry nobody holds (nor, for an area, any skill): the database keeps the rest. */
export async function deleteCatalogItem(kind: CatalogKind, id: string): Promise<void> {
  const { data, error } = await supabase.from(TABLES[kind]).delete().eq('id', id).select('id')
  if (error) throw new Error(tError(error.code === '23503' ? 'catalogInUse' : 'actionFailed'))
  if (!data || data.length === 0) throw new Error(tError('actionFailed'))
}

/** Numbers the entries (a whole catalog, or one area of it) 1..n as given, writing only the ones that moved. */
export async function saveCatalogOrder(kind: CatalogKind, ordered: readonly CatalogItem[]): Promise<void> {
  const moved = ordered.map((item, i) => ({ item, position: i + 1 })).filter((m) => m.item.position !== m.position)
  await Promise.all(moved.map((m) => update(kind, m.item.id, { position: m.position })))
}
