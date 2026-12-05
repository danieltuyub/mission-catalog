import { tError } from '../i18n'
import type { Pin, PinStatus } from '../types'
import { supabase } from './supabaseClient'

export const PIN_STATUSES: readonly PinStatus[] = ['available', 'paused', 'unavailable']

/** Their colours: the dot of a marker (`color`) and the chip. Always shown with their name. */
export const PIN_STATUS_META: Record<PinStatus, { color: string; chip: string; dot: string }> = {
  available: { color: '#16a34a', chip: 'bg-green-100 text-green-800', dot: 'bg-green-600' },
  paused: { color: '#f59e0b', chip: 'bg-amber-100 text-amber-800', dot: 'bg-amber-500' },
  unavailable: { color: '#94a3b8', chip: 'bg-slate-200 text-slate-700', dot: 'bg-slate-400' },
}

export const statusOf = (pin: Pick<Pin, 'status'>): PinStatus => pin.status ?? 'available'

export async function setPinStatus(pinId: string, status: PinStatus): Promise<void> {
  const { error } = await supabase.rpc('set_pin_status', { p_pin: pinId, p_status: status })
  if (error) throw new Error(tError('actionFailed'))
}
