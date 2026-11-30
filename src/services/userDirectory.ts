import { tError } from '../i18n'
import { supabase } from './supabaseClient'

export interface DirectoryUser {
  id: string
  firstName: string
  lastName: string
  /** Empty without `users.manage`. */
  email: string
  createsProjects: boolean
}

/** Who is who, newest first: for anyone who can open a tab of the admin panel. */
export async function listUserDirectory(): Promise<DirectoryUser[]> {
  const { data, error } = await supabase.rpc('admin_user_directory')
  if (error) throw new Error(tError('loadUsers'))
  return (data as { user_id: string; first_name: string; last_name: string; email: string | null; creates_projects: boolean }[]).map(
    (r) => ({
      id: r.user_id,
      firstName: r.first_name,
      lastName: r.last_name,
      email: r.email ?? '',
      createsProjects: r.creates_projects,
    }),
  )
}
