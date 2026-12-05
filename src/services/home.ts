import { tError } from '../i18n'
import type { Project } from '../types'
import { localized } from './localized'
import { getProjectsByIds } from './projectService'
import { supabase } from './supabaseClient'

const VIDEOS = 'home_videos'
const COLUMNS = 'id, title, title_en, description, description_en, youtube_id, active'
export const MAX_HOME_PROJECTS = 6
export const MAX_VIDEO_TITLE = 120
export const MAX_VIDEO_DESCRIPTION = 300

export interface HomeVideo {
  id: string
  /** In Spanish, as `description`; the `En` ones may be empty. */
  title: string
  titleEn: string
  /** Shown beside the video; may be empty. */
  description: string
  descriptionEn: string
  youtubeId: string
  /** On show on the home page; at most one is. */
  active: boolean
}

interface VideoRow {
  id: string
  title: string
  title_en: string
  description: string
  description_en: string
  youtube_id: string
  active: boolean
}

const toVideo = (r: VideoRow): HomeVideo => ({
  id: r.id,
  title: r.title,
  titleEn: r.title_en,
  description: r.description,
  descriptionEn: r.description_en,
  youtubeId: r.youtube_id,
  active: r.active,
})

/** A video's words in the viewer's language. */
export const videoText = (video: HomeVideo) => ({
  title: localized(video.title, video.titleEn),
  description: localized(video.description, video.descriptionEn),
})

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

export type HomeVideoInput = Pick<HomeVideo, 'title' | 'titleEn' | 'description' | 'descriptionEn' | 'youtubeId'> & { id?: string }

/** Adds a video (no `id`) or edits one. */
export async function saveHomeVideo({ id, title, titleEn, description, descriptionEn, youtubeId }: HomeVideoInput): Promise<void> {
  const values = {
    title: title.trim(),
    title_en: titleEn.trim(),
    description: description.trim(),
    description_en: descriptionEn.trim(),
    youtube_id: youtubeId,
  }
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
