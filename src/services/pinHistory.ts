import { tError } from '../i18n'
import { toAuditEntry, type AuditEntry, type AuditRow } from './auditLog'
import { supabase } from './supabaseClient'

/**
 * Everything recorded about a pin and the requests for it, newest first (whoever manages it: the database
 * refuses anyone else). The exact place reads `hidden` for who may not know it.
 */
export async function listPinHistory(pinId: string): Promise<AuditEntry[]> {
  const { data, error } = await supabase.rpc('pin_history', { p_pin: pinId })
  if (error) throw new Error(tError('loadAudit'))
  return (data as Omit<AuditRow, 'entity_id' | 'entity_label'>[]).map((r) => toAuditEntry({ ...r, entity_id: null, entity_label: null }))
}
