import { tError } from '../i18n'
import { listSkills, type Choices, type Skill } from './profileDetails'
import { supabase } from './supabaseClient'

async function listProjectSkillIds(projectId: string): Promise<string[]> {
  const { data, error } = await supabase.from('project_skills').select('skill_id').eq('project_id', projectId)
  if (error) throw new Error(tError('loadProjectSkills'))
  return (data as { skill_id: string }[]).map((r) => r.skill_id)
}

/** The skill catalog and what the project asks for; with an empty id (a new project), nothing yet. */
export async function getProjectSkillChoices(projectId: string): Promise<Choices<Skill>> {
  const [catalog, selected] = await Promise.all([listSkills(), projectId ? listProjectSkillIds(projectId) : []])
  return { catalog, selected }
}

/** Replaces the project's skills, of both categories. */
export async function setProjectSkills(projectId: string, ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_project_skills', { target: projectId, ids })
  if (!error) return
  if (error.message.includes('invalid_skill')) throw new Error(tError('invalidChoice'))
  throw new Error(tError('saveProjectSkills'))
}
