export type ProjectStatus = 'open' | 'closed' | 'paused'

export interface ProjectImage {
  id: string
  /** Path inside the `project-images` bucket. */
  path: string
  position: number
  alt: string | null
}

export interface Project {
  id: string
  name: string
  responsible: string | null
  description: string | null
  /** ISO date (YYYY-MM-DD) */
  started_at: string | null
  country: string | null
  /** ISO code derived by the database from `country`; null when it matches none. */
  country_code?: string | null
  region: string | null
  /** Contact data: only for verified profiles and whoever edits the project. */
  phone?: string | null
  mail?: string | null
  /** The viewer may not read the contact: `phone` and `mail` are absent. */
  contact_hidden?: boolean
  status: ProjectStatus
  /** Whether people may ask to take part (only while open). Not loaded for guests nor by the lists. */
  accepts_applications?: boolean
  /** Owner: the creator of the project (null for projects created before roles existed). */
  created_by?: string | null
  created_at: string
  updated_at: string
  /** Long text for the detail page. Only loaded by the detail query, not the list. */
  details?: string | null
  /** Present when the query embeds `project_images`. */
  project_images?: ProjectImage[]
}
