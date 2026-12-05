import { tError } from '../i18n'
import { supabase } from './supabaseClient'

export const MAX_HIDE_REASON = 500

export interface HiddenPin {
  reason: string
  hiddenAt: string
}

/** The hidden pins the viewer is told about (those they manage, and their own), by pin id. */
export async function listHiddenPins(): Promise<Map<string, HiddenPin>> {
  const { data, error } = await supabase.from('pin_hidden').select('pin_id, reason, hidden_at')
  if (error) throw new Error(tError('actionFailed'))
  const rows = data as { pin_id: string; reason: string; hidden_at: string }[]
  return new Map(rows.map((r) => [r.pin_id, { reason: r.reason, hiddenAt: r.hidden_at }]))
}

/** Hides a pin, saying why, or shows it again. */
export async function setPinHidden(pinId: string, hidden: boolean, reason = ''): Promise<void> {
  const { error } = await supabase.rpc('set_pin_hidden', { p_pin: pinId, p_hidden: hidden, p_reason: reason })
  if (error) throw new Error(tError(error.code === '42501' ? 'outsideZone' : 'actionFailed'))
}
