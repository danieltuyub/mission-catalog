import { tError } from '../i18n'
import type { Project } from '../types'
import { getProjectsByIds } from './projectService'
import { supabase } from './supabaseClient'

const VIDEOS = 'home_videos'
const COLUMNS = 'id, title, description, youtube_id, active'
export const MAX_HOME_PROJECTS = 6
export const MAX_VIDEO_TITLE = 120
export const MAX_VIDEO_DESCRIPTION = 300

export interface HomeVideo {
  id: string
  title: string
  /** Shown beside the video; may be empty. */
  description: string
  youtubeId: string
  /** On show on the home page; at most one is. */
  active: boolean
}

interface VideoRow {
  id: string
  title: string
  description: string
  youtube_id: string
  active: boolean
}

const toVideo = (r: VideoRow): HomeVideo => ({ id: r.id, title: r.title, description: r.description, youtubeId: r.youtube_id, active: r.active })

/** Newest first. Without `home.manage` only the one on show comes back. */
export async function listHomeVideos(): Promise<HomeVideo[]> {
  const { data, error } = await supabase.from(VIDEOS).select(COLUMNS).order('created_at', { ascending: false })
  if (error) throw new Error(tError('loadHome'))
  return (data as VideoRow[]).map(toVideo)
}

export async function getActiveHomeVideo(): Promise<HomeVideo | null> {
  const { data, error } = await supabase.from(VIDEOS).select(COLUMNS).eq('active', true).maybeSingle()
  if (error) throw new Error(tError('loadHome'))
  return data ? toVideo(data as VideoRow) : null
}

/** Adds a video (no `id`) or edits one. */
export async function saveHomeVideo({ id, title, description, youtubeId }: { id?: string; title: string; description: string; youtubeId: string }): Promise<void> {
  const values = { title: title.trim(), description: description.trim(), youtube_id: youtubeId }
  const { error } = id ? await supabase.from(VIDEOS).update(values).eq('id', id) : await supabase.from(VIDEOS).insert(values)
  if (error) throw new Error(tError('saveHome'))
}

/** Showing one takes the previous one down (the database does it). */
export async function setHomeVideoActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from(VIDEOS).update({ active }).eq('id', id)
  if (error) throw new Error(tError('saveHome'))
}

export async function deleteHomeVideo(id: string): Promise<void> {
  const { error } = await supabase.from(VIDEOS).delete().eq('id', id)
  if (error) throw new Error(tError('saveHome'))
}

/** The projects chosen for the home page, in their order. */
export async function listHomeProjects(): Promise<Project[]> {
  const { data, error } = await supabase.from('home_projects').select('project_id').order('position')
  if (error) throw new Error(tError('loadHome'))
  const ids = (data as { project_id: string }[]).map((r) => r.project_id)
  const projects = new Map((await getProjectsByIds(ids)).map((p) => [p.id, p]))
  return ids.flatMap((id) => projects.get(id) ?? [])
}

/** Replaces the whole selection, in this order. */
export async function setHomeProjects(ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_home_projects', { project_ids: ids })
  if (error) throw new Error(tError('saveHome'))
}
