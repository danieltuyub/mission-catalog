import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { tError } from '../../i18n'
import { ConfirmButton } from '../../pages/admin/ui'
import { primaryButton } from '../../pages/admin/styles'
import {
  ContentChangedError,
  SUBJECTS,
  getVerificationStates,
  verifyProfile,
  type ContentDates,
  type Subject,
  type VerificationState,
} from '../../services/profileDetails'
import { showToast } from '../../services/toast'
import { Card, ErrorText, Loaded } from './ui'

const TONE: Record<VerificationState, string> = {
  verified: 'bg-green-50 text-green-800',
  outdated: 'bg-amber-50 text-amber-800',
  none: 'bg-stone-100 text-stone-600',
}

/** What a validator needs to act. */
export interface Review {
  /** The dates of the content on screen. */
  seen: ContentDates
  onDone: () => void
  /** The content changed meanwhile: everything has to be read again. */
  onStale: () => void
}

/** What is verified, with buttons when there is a `review`. `version` changes when the profile was saved. */
export default function VerificationCard({ userId, version, review }: { userId: string; version: number; review?: Review }) {
  const { t } = useTranslation('profile')
  const state = useLoad(getVerificationStates, userId, version)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function verify({ seen, onDone, onStale }: Review, subject: Subject, verified: boolean) {
    setBusy(true)
    setError(null)
    try {
      await verifyProfile(userId, subject, verified, seen[subject])
      showToast(t(verified ? 'verification.done' : 'verification.removed'))
      onDone()
    } catch (e) {
      if (e instanceof ContentChangedError) {
        showToast(e.message)
        onStale()
        return
      }
      setError(e instanceof Error ? e.message : tError('actionFailed'))
    }
    setBusy(false)
  }

  return (
    <Card title={t('verification.title')}>
      <Loaded state={state}>
        {(states) => (
          <dl className="space-y-2 text-sm">
            {SUBJECTS.map((subject) => {
              const name = t(`verification.${subject}`)
              return (
                <div key={subject} className="flex flex-wrap items-center justify-between gap-2">
                  <dt className="text-stone-700">{name}</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[states[subject]]}`}>
                      {t(`verification.${states[subject]}`)}
                    </span>
                    {review &&
                      (states[subject] === 'verified' ? (
                        <ConfirmButton
                          label={t('verification.remove')}
                          confirmLabel={t('verification.confirmRemove')}
                          disabled={busy}
                          onConfirm={() => void verify(review, subject, false)}
                        />
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={t('verification.verifyAria', { subject: name })}
                          onClick={() => void verify(review, subject, true)}
                          className={primaryButton}
                        >
                          {t('verification.verify')}
                        </button>
                      ))}
                  </dd>
                </div>
              )
            })}
          </dl>
        )}
      </Loaded>
      {error && (
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </Card>
  )
}
