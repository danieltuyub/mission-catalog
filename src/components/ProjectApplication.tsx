import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../hooks/useLoad'
import { ghostButton, inputClass, primaryButton } from '../pages/admin/styles'
import { ConfirmButton } from '../pages/admin/ui'
import {
  MAX_APPLICATION_EMAIL,
  MAX_APPLICATION_MESSAGE,
  MAX_APPLICATION_PHONE,
  applyToProject,
  getLastContact,
  isActive,
  listMyApplications,
  withdrawApplication,
  type MyApplication,
} from '../services/applications'
import { SUBJECTS, getVerificationStates, type Subject, type VerificationState } from '../services/profileDetails'
import { APPLICATION_CHIP } from './applicationStatus'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const field = `${inputClass} mt-1 w-full`

function ApplicationForm({ projectId, userId, onSent, onCancel }: { projectId: string; userId: string; onSent: () => void; onCancel: () => void }) {
  const { t } = useTranslation('project')
  const [values, setValues] = useState({ message: '', phone: '', email: '' })
  const [consent, setConsent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [prefilled, setPrefilled] = useState(false)
  /** The user wrote a phone or an email: what arrives late must not replace it. */
  const typed = useRef(false)

  useEffect(() => {
    let cancelled = false
    getLastContact(userId).then(
      (last) => {
        if (cancelled || typed.current || (!last.phone && !last.email)) return
        setValues((v) => ({ ...v, ...last }))
        setPrefilled(true)
      },
      () => {}, // the fields just start empty
    )
    return () => {
      cancelled = true
    }
  }, [userId])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (sending) return
    const email = values.email.trim()
    if (!values.message.trim()) return setError(t('apply.messageRequired'))
    if (email && !EMAIL.test(email)) return setError(t('form.mailInvalid'))
    if (!consent) return setError(t('apply.consentRequired'))
    setSending(true)
    setError(null)
    try {
      await applyToProject(projectId, values)
      onSent()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('apply.failed'))
      setSending(false)
    }
  }

  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => {
    if (key !== 'message') typed.current = true
    setValues((v) => ({ ...v, [key]: e.target.value }))
  }

  return (
    <form noValidate onSubmit={submit} aria-label={t('apply.title')} className="space-y-4 text-sm text-gray-700">
      <label className="block">
        {t('apply.message')}
        <textarea
          autoFocus
          rows={4}
          maxLength={MAX_APPLICATION_MESSAGE}
          value={values.message}
          onChange={set('message')}
          className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-gray-900 outline-none focus:border-brand-sage focus:ring-1 focus:ring-brand-sage"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          {t('apply.phone')}
          <input type="tel" maxLength={MAX_APPLICATION_PHONE} value={values.phone} onChange={set('phone')} className={field} />
        </label>
        <label className="block">
          {t('apply.email')}
          <input type="email" maxLength={MAX_APPLICATION_EMAIL} value={values.email} onChange={set('email')} className={field} />
        </label>
      </div>
      {prefilled && <p className="text-xs text-stone-500">{t('apply.prefilled')}</p>}
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-brand-primary" />
        <span>{t('apply.consent')}</span>
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={sending} className={ghostButton}>
          {t('form.cancel')}
        </button>
        <button type="submit" disabled={sending} className={primaryButton}>
          {sending ? t('apply.sending') : t('apply.send')}
        </button>
      </div>
    </form>
  )
}

/** In place of the offer to apply: which verifications are missing, and where to complete the profile. */
function VerificationRequired({ states }: { states: Record<Subject, VerificationState> }) {
  const { t } = useTranslation(['project', 'profile'])
  return (
    <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-stone-700">
      <p className="font-medium text-brand-primary">{t('apply.verification.title')}</p>
      <ul className="space-y-1.5">
        {SUBJECTS.map((subject) => {
          const done = states[subject] === 'verified'
          return (
            <li key={subject} className="flex flex-wrap items-center gap-2">
              <span aria-hidden="true" className={done ? 'text-green-700' : 'text-amber-700'}>
                {done ? '✓' : '○'}
              </span>
              {t(`verification.${subject}`, { ns: 'profile' })}
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${done ? 'bg-green-100 text-green-800' : 'bg-white text-amber-800'}`}>
                {t(`verification.${states[subject]}`, { ns: 'profile' })}
              </span>
            </li>
          )
        })}
      </ul>
      <a href="#/cuenta/ficha" className="inline-block underline underline-offset-2 hover:text-brand-primary">
        {t('apply.verification.complete')}
      </a>
    </div>
  )
}

/**
 * Taking part in a project: the viewer's application and what they can do with it. Nothing at all when the
 * project takes none and they never sent one. Applying takes every verification of the profile.
 */
export default function ProjectApplication({ projectId, userId, accepting }: { projectId: string; userId: string; accepting: boolean }) {
  const { t } = useTranslation('project')
  const [result, setResult] = useState<{ key: string; applications?: MyApplication[]; error?: string } | null>(null)
  const [version, setVersion] = useState(0)
  const [writing, setWriting] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const verification = useLoad(getVerificationStates, userId, version)
  const key = `${userId} ${projectId}`

  useEffect(() => {
    let cancelled = false
    listMyApplications(userId, projectId).then(
      (applications) => !cancelled && setResult({ key, applications }),
      (e: unknown) => !cancelled && setResult({ key, error: e instanceof Error ? e.message : t('apply.failed') }),
    )
    return () => {
      cancelled = true
    }
  }, [userId, projectId, key, version, t])

  const current = result?.key === key ? result : null
  if (!current) return null
  const last = current.applications?.[0]
  const active = !!last && isActive(last.status)
  if (!current.error && !last && !accepting) return null
  const verified = !!verification.data && SUBJECTS.every((s) => verification.data?.[s] === 'verified')

  async function withdraw(id: string) {
    setWithdrawing(true)
    setError(null)
    try {
      await withdrawApplication(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('apply.failed'))
    }
    reload()
    setWithdrawing(false)
  }

  return (
    <section aria-labelledby="project-apply" className="mt-8 border-t border-stone-100 pt-6">
      <div className="max-w-3xl space-y-4">
        <h2 id="project-apply" className="text-lg font-semibold text-brand-primary">
          {t('apply.title')}
        </h2>
        {(current.error ?? error) && (
          <p role="alert" className="text-sm text-red-700">
            {current.error ?? error}
          </p>
        )}
        {last && (
          <div className="space-y-2 text-sm text-stone-600">
            <p className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${APPLICATION_CHIP[last.status]}`}>{t(`apply.status.${last.status}`)}</span>
              {t(`apply.state.${last.status}`)}
            </p>
            {last.note && (last.status === 'approved' || last.status === 'rejected') && (
              <p className="whitespace-pre-line">{t(last.status === 'rejected' ? 'apply.reason' : 'apply.note', { text: last.note })}</p>
            )}
            {active && <ConfirmButton label={t('apply.withdraw')} confirmLabel={t('apply.confirmWithdraw')} disabled={withdrawing} onConfirm={() => void withdraw(last.id)} />}
          </div>
        )}
        {!current.error && !active && accepting && (
          <>
            {verification.error && (
              <p role="alert" className="text-sm text-red-700">
                {verification.error}
              </p>
            )}
            {verification.data &&
              (!verified ? (
                <VerificationRequired states={verification.data} />
              ) : writing ? (
                <ApplicationForm
                  projectId={projectId}
                  userId={userId}
                  onCancel={() => setWriting(false)}
                  onSent={() => {
                    setWriting(false)
                    reload()
                  }}
                />
              ) : (
                <button type="button" onClick={() => setWriting(true)} className={primaryButton}>
                  {t(last ? 'apply.again' : 'apply.start')}
                </button>
              ))}
          </>
        )}
      </div>
    </section>
  )
}
