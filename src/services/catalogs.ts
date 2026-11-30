import { tError } from '../i18n'
import type { SkillCategory } from './profileDetails'
import { supabase } from './supabaseClient'

export const CATALOG_KINDS = ['manual', 'spiritual', 'training'] as const
/** A skill category, or the trainings. */
export type CatalogKind = SkillCategory | 'training'

export const MAX_SKILL_NAME = 100
export const MAX_TRAINING_NAME = 150

export interface CatalogItem {
  id: string
  nameEs: string
  /** Trainings have a single name: both hold it. */
  nameEn: string
  active: boolean
  position: number
}

export type Catalogs = Record<CatalogKind, CatalogItem[]>

export interface CatalogNames {
  nameEs: string
  nameEn: string
}

interface Row {
  id: string
  active: boolean
  position: number
}
type SkillRow = Row & { category: SkillCategory; name_es: string; name_en: string }
type TrainingRow = Row & { name: string }

const tableOf = (kind: CatalogKind) => (kind === 'training' ? 'trainings' : 'skills')

const columnsOf = (kind: CatalogKind, { nameEs, nameEn }: CatalogNames) =>
  kind === 'training' ? { name: nameEs.trim() } : { name_es: nameEs.trim(), name_en: nameEn.trim() }

function writeError(error: { code?: string }): Error {
  return new Error(tError(error.code === '23505' ? 'duplicateName' : 'actionFailed'))
}

/** Every entry, inactive ones included, in the order the profile cards list them. */
export async function listCatalogs(): Promise<Catalogs> {
  const [skills, trainings] = await Promise.all([
    supabase.from('skills').select('id, category, name_es, name_en, active, position').order('position').order('name_es'),
    supabase.from('trainings').select('id, name, active, position').order('position').order('name'),
  ])
  if (skills.error || trainings.error) throw new Error(tError('loadCatalogs'))
  const ofCategory = (category: SkillCategory) =>
    (skills.data as SkillRow[])
      .filter((s) => s.category === category)
      .map((s) => ({ id: s.id, nameEs: s.name_es, nameEn: s.name_en, active: s.active, position: s.position }))
  return {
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

export async function addCatalogItem(kind: CatalogKind, names: CatalogNames, position: number): Promise<void> {
  const row: Record<string, unknown> = { ...columnsOf(kind, names), position }
  if (kind !== 'training') row.category = kind
  const { error } = await supabase.from(tableOf(kind)).insert(row)
  if (error) throw writeError(error)
}

/** An update that RLS hides touches no row and reports no error. */
async function update(kind: CatalogKind, id: string, changes: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabase.from(tableOf(kind)).update(changes).eq('id', id).select('id')
  if (error) throw writeError(error)
  if (!data || data.length === 0) throw new Error(tError('actionFailed'))
}

export const renameCatalogItem = (kind: CatalogKind, id: string, names: CatalogNames) => update(kind, id, columnsOf(kind, names))

export const setCatalogItemActive = (kind: CatalogKind, id: string, active: boolean) => update(kind, id, { active })

/** Numbers the entries 1..n as given, writing only the ones that moved. */
export async function saveCatalogOrder(kind: CatalogKind, ordered: readonly CatalogItem[]): Promise<void> {
  const moved = ordered.map((item, i) => ({ item, position: i + 1 })).filter((m) => m.item.position !== m.position)
  await Promise.all(moved.map((m) => update(kind, m.item.id, { position: m.position })))
}
