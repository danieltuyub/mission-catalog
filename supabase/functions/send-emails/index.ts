// Empties the email queue over SMTP. Two callers: the database every minute (header `x-cron-secret`), and a
// signed-in user with `notifications.manage` asking for a test, sent at once and answering what happened.
//
// Secrets (README, "Email"): SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM, APP_URL, CRON_SECRET and,
// in development, MAIL_ONLY_TO. Ports 25 and 587 are closed to Edge Functions.
//
// Deploy: npx supabase functions deploy send-emails   (`verify_jwt` is off in config.toml: it checks callers itself)
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6'
import { allowed, renderEmail } from './render.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

interface Claimed {
  id: number
  email: string
  name: string
  locale: string
  subject: string
  body: string
  button: string
  data: Record<string, unknown>
}

function readConfig() {
  const env = (name: string) => Deno.env.get(name) ?? ''
  const config = {
    host: env('SMTP_HOST'),
    port: Number(env('SMTP_PORT') || 465),
    user: env('SMTP_USER'),
    pass: env('SMTP_PASS'),
    from: env('MAIL_FROM'),
    appUrl: env('APP_URL'),
    onlyTo: env('MAIL_ONLY_TO'),
  }
  const missing = Object.entries({ SMTP_HOST: config.host, SMTP_USER: config.user, SMTP_PASS: config.pass, MAIL_FROM: config.from, APP_URL: config.appUrl })
    .filter(([, value]) => !value)
    .map(([name]) => name)
  return { config, missing }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' })

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) return reply(500, { error: 'misconfigured' })

  const cronSecret = Deno.env.get('CRON_SECRET')
  const fromCron = !!cronSecret && req.headers.get('x-cron-secret') === cronSecret
  const authorization = req.headers.get('Authorization')
  if (!fromCron && !authorization) return reply(401, { error: 'unauthorized' })

  const { config, missing } = readConfig()
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

  // A test: the database says whether the caller may ask for it.
  let only: number | null = null
  if (!fromCron) {
    const asCaller = createClient(url, anonKey, { global: { headers: { Authorization: authorization! } } })
    // Checked first, so a missing secret does not leave a test waiting in the queue.
    const { data: may, error } = await asCaller.rpc('has_permission', { p: 'notifications.manage' })
    if (error || may !== true) return reply(403, { error: 'forbidden' })
    if (missing.length) return reply(200, { status: 'failed', error: `Missing secrets: ${missing.join(', ')}` })
    const { data: queued, error: queueError } = await asCaller.rpc('queue_test_email')
    if (queueError) return reply(500, { error: 'queue_failed' })
    if (queued === null) return reply(200, { status: 'skipped' })
    only = queued as number
  }
  // Nothing is taken from the queue while it cannot be sent.
  if (missing.length) return reply(500, { error: 'misconfigured' })

  const { data, error } = await admin.rpc('claim_emails', { p_limit: 20, p_only: only })
  if (error) return reply(500, { error: 'claim_failed' })

  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    // 465 speaks TLS from the start; other ports upgrade with STARTTLS.
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 10_000,
  })

  let result: { status: string; to?: string; error?: string } = { status: 'skipped' }
  let sent = 0
  for (const mail of data as Claimed[]) {
    let status = 'sent'
    let problem = ''
    if (!allowed(mail.email, config.onlyTo)) {
      status = 'skipped'
      problem = 'Not in MAIL_ONLY_TO'
    } else {
      try {
        await transport.sendMail({ from: config.from, to: mail.email, ...renderEmail(mail, config.appUrl) })
        sent += 1
      } catch (e) {
        status = 'failed'
        problem = e instanceof Error ? e.message : String(e)
      }
    }
    // A test is not retried: whoever asked reads the error now.
    await admin.rpc('finish_email', { p_id: mail.id, p_status: status, p_error: problem, p_retry: fromCron })
    result = { status, to: mail.email, ...(problem && { error: problem }) }
  }
  transport.close()

  return reply(200, fromCron ? { sent, taken: (data as Claimed[]).length } : result)
})
