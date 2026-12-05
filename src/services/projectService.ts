import type { Project, ProjectStatus } from '../types'
import { supabase } from './supabaseClient'

const TABLE = 'projects'
const IMAGES = 'project_images(id, path, alt, position)'
// Summary columns: what the list shows and what guests may read; members' detail adds `details`. Contact
// data (phone, mail) is no column anyone selects: `project_contact()` says who reads it.
export const SUMMARY_COLUMNS = 'id, name, responsible, description, started_at, country, country_code, region, status, created_by, created_at, updated_at'
export const FULL_COLUMNS = `${SUMMARY_COLUMNS}, details, accepts_applications`
const SUMMARY_SELECT = `${SUMMARY_COLUMNS}, ${IMAGES}`
const FULL_SELECT = `${FULL_COLUMNS}, ${IMAGES}`

export const DEFAULT_PAGE_SIZE = 4

export type ProjectSort = 'name' | 'created_at'
export type SortDirection = 'asc' | 'desc'
export const DEFAULT_SORT: ProjectSort = 'name'

// Natural direction per field: name A→Z, created_at newest first.
export const DEFAULT_DIRECTION: Record<ProjectSort, SortDirection> = {
  name: 'asc',
  created_at: 'desc',
}

/** Within a field the values are OR-ed; across fields they are AND-ed. Empty = no filter. */
export interface ProjectFilters {
  status: ProjectStatus[]
  country: string[]
  region: string[]
  responsible: string[]
  /** Only the projects the signed-in user created. */
  mine?: boolean
}

export const EMPTY_FILTERS: ProjectFilters = { status: [], country: [], region: [], responsible: [] }

export interface FilterOptions {
  country: string[]
  region: string[]
  responsible: string[]
}

export interface ProjectsPage {
  data: Project[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface GetProjectsOptions {
  page?: number
  pageSize?: number
  sort?: ProjectSort
  direction?: SortDirection
  filters?: Partial<ProjectFilters>
}

export async function getProjects({
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE,
  sort = DEFAULT_SORT,
  direction = DEFAULT_DIRECTION[sort],
  filters = {},
}: GetProjectsOptions = {}): Promise<ProjectsPage> {
  const safePage = Math.max(1, Math.floor(page))
  const safeSize = Math.max(1, Math.floor(pageSize))
  const from = (safePage - 1) * safeSize

  // Filters must be applied before order/range (PostgREST builder types).
  let query = supabase.from(TABLE).select(SUMMARY_SELECT, { count: 'exact' })
  if (filters.mine) {
    // getSession waits for the client to restore the session, so it is safe right after page load.
    const { data: auth } = await supabase.auth.getSession()
    const userId = auth.session?.user.id
    // Without a session there is nothing of theirs to show.
    if (!userId) return { data: [], total: 0, page: safePage, pageSize: safeSize, totalPages: 0 }
    query = query.eq('created_by', userId)
  }
  for (const column of ['status', 'country', 'region', 'responsible'] as const) {
    const values = filters[column]
    if (values && values.length > 0) query = query.in(column, values)
  }

  const { data, error, count } = await query
    .order(sort, { ascending: direction === 'asc' })
    .order('id')
    .range(from, from + safeSize - 1)

  if (error) throw error

  const total = count ?? 0
  return {
    data: data as Project[],
    total,
    page: safePage,
    pageSize: safeSize,
    totalPages: Math.ceil(total / safeSize),
  }
}

/** Every project the user created, by name. The catalog is small: no paging. */
export async function getCreatedProjects(userId: string): Promise<Project[]> {
  const { data, error } = await supabase.from(TABLE).select(SUMMARY_SELECT).eq('created_by', userId).order('name').order('id')
  if (error) throw error
  return data as Project[]
}

/** The projects with these ids, by name (ids of deleted projects simply do not come back). */
export async function getProjectsByIds(ids: string[]): Promise<Project[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase.from(TABLE).select(SUMMARY_SELECT).in('id', ids).order('name').order('id')
  if (error) throw error
  return data as Project[]
}

const byAlphabet = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' })

// Options do not depend on page, sort or filters: fetch once per session.
let optionsRequest: Promise<FilterOptions> | null = null

export function getProjectFilterOptions(): Promise<FilterOptions> {
  optionsRequest ??= (async () => {
    const { data, error } = await supabase.rpc('project_filter_options')
    if (error) throw error
    const raw = (data ?? {}) as Partial<Record<keyof FilterOptions, string[]>>
    return {
      country: [...(raw.country ?? [])].sort(byAlphabet),
      region: [...(raw.region ?? [])].sort(byAlphabet),
      responsible: [...(raw.responsible ?? [])].sort(byAlphabet),
    }
  })().catch((e: unknown) => {
    optionsRequest = null // allow retry after a failure
    throw e
  })
  return optionsRequest
}

export function clearFilterOptionsCache(): void {
  optionsRequest = null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Null when the id is not a valid uuid or no project has it.
 * `full` loads the details and the contact, if the viewer may read it (members); without it only the summary (guests).
 */
export async function getProjectById(id: string, full = true): Promise<Project | null> {
  if (!UUID.test(id)) return null
  const { data, error } = await supabase.from(TABLE).select(full ? FULL_SELECT : SUMMARY_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  const project = (data as Project | null) ?? null
  return project && full ? { ...project, ...(await getProjectContact(id)) } : project
}

async function getProjectContact(id: string): Promise<Pick<Project, 'phone' | 'mail' | 'contact_hidden'>> {
  const { data, error } = await supabase.rpc('project_contact', { project: id })
  if (error) throw error
  const contact = data as { hidden: boolean; phone?: string | null; mail?: string | null } | null
  return !contact || contact.hidden ? { contact_hidden: true } : { phone: contact.phone, mail: contact.mail }
}
