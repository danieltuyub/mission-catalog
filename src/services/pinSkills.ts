import { supabase } from './supabaseClient'

export interface PinSkill {
  name_es: string
  name_en: string
}

/** The verified spiritual skills a profile pin shows; none for any other pin. */
export async function getPinSkills(pinId: string): Promise<PinSkill[]> {
  const { data, error } = await supabase.rpc('pin_spiritual_skills', { p_pin: pinId })
  if (error) throw error
  return (data ?? []) as PinSkill[]
}
