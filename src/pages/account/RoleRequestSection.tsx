import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import FormSelect from '../../components/FormSelect'
import { useRoles } from '../../hooks/useRoles'
import { MAX_ROLE_MESSAGE, createRoleRequest, getMyRoleState, type RoleRequest } from '../../services/roleRequests'

const control =
  'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-brand-sage focus:ring-1 focus:ring-brand-sage aria-invalid:border-red-500'

/**
 * Asking for a role marked as requestable, with a message for the admin; one request waits at a time.
 * Renders nothing when there is nothing to ask for and nothing was ever asked.
 */
export default function RoleRequestSection({ userId }: { userId: string }) {
  const { t } = useTranslation('account')
  const { roles, error: rolesError, nameOfRole } = useRoles()
  const [state, setState] = useState<{ held: string[]; requests: RoleRequest[] } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const [choice, setChoice] = useState('')
  const [message, setMessage] = useState('')
  const [missing, setMissing] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    getMyRoleState(userId).then(
      (next) => {
        if (cancelled) return
        setState(next)
        setLoadError(null)
      },
      (e: unknown) => !cancelled && setLoadError(e instanceof Error ? e.message : t('roleRequest.failed')),
    )
    return () => {
      cancelled = true
    }
  }, [userId, version, t])

  const failure = loadError ?? rolesError
  const last = state?.requests[0]
  const pending = last?.status === 'pending'
  const available = roles.filter((r) => r.requestable && !state?.held.includes(r.id))
  if (!failure && (!state || roles.length === 0 || (!last && available.length === 0))) return null
  const role = available.find((r) => r.id === choice)?.id ?? available[0]?.id

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (sending || !role) return
    setMissing(false)
    if (!message.trim()) {
      setMissing(true)
      return setError(t('roleRequest.messageRequired'))
    }
    setSending(true)
    setError(null)
    try {
      await createRoleRequest(role, message)
      setMessage('')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('roleRequest.failed'))
    }
    // Sent, or another one was already waiting: show what is true now.
    reload()
    setSending(false)
  }

  return (
    <section aria-labelledby="account-role-section" className="border-t border-stone-200 pt-6">
      <h2 id="account-role-section" className="mb-4 text-xs font-semibold uppercase tracking-wide text-stone-500">
        {t('roleRequest.title')}
      </h2>
      {failure ? (
        <p role="alert" className="text-sm text-red-700">
          {failure}
        </p>
      ) : (
        <div className="space-y-4">
          {last && <p className="text-sm text-stone-600">{t(`roleRequest.${last.status}`, { role: nameOfRole(last.role) })}</p>}
          {!pending && role && (
            <form noValidate onSubmit={submit} aria-label={t('roleRequest.title')} className="space-y-4">
              <div className="text-sm text-gray-700 sm:w-1/2 sm:pr-2">
                <label htmlFor="account-role">{t('roleRequest.role')}</label>
                <FormSelect id="account-role" value={role} onChange={(e) => setChoice(e.target.value)} className={control}>
                  {available.map((r) => (
                    <option key={r.id} value={r.id}>
                      {nameOfRole(r.id)}
                    </option>
                  ))}
                </FormSelect>
              </div>
              <div className="text-sm text-gray-700">
                <label htmlFor="account-role-message">{t('roleRequest.message')}</label>
                <textarea
                  id="account-role-message"
                  rows={3}
                  maxLength={MAX_ROLE_MESSAGE}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={control}
                  aria-invalid={missing || undefined}
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={sending}
                  className="h-10 rounded-full bg-brand-primary px-6 text-sm font-medium text-brand-blush hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage disabled:opacity-50"
                >
                  {sending ? t('roleRequest.sending') : t('roleRequest.send')}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  )
}
