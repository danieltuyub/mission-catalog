import { tError } from '../i18n'
import { supabase } from './supabaseClient'

export interface TestEmailResult {
  status: 'sent' | 'skipped' | 'failed'
  /** The address it went to: the caller's own. */
  to?: string
  /** What the mail server (or the configuration) answered. */
  error?: string
}

/** Sends a test to the signed-in user right away (`notifications.manage`). */
export async function sendTestEmail(): Promise<TestEmailResult> {
  const { data, error } = await supabase.functions.invoke('send-emails', { body: {} })
  if (error || !data) throw new Error(tError('actionFailed'))
  return data as TestEmailResult
}
