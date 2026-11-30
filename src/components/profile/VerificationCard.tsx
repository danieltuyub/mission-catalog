import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { SUBJECTS, getVerificationStates, type VerificationState } from '../../services/profileDetails'
import { Card, Loaded } from './ui'

const TONE: Record<VerificationState, string> = {
  verified: 'bg-green-50 text-green-800',
  outdated: 'bg-amber-50 text-amber-800',
  none: 'bg-stone-100 text-stone-600',
}

/** What is verified, read only. `version` changes when the profile was saved. */
export default function VerificationCard({ userId, version }: { userId: string; version: number }) {
  const { t } = useTranslation('profile')
  const state = useLoad(getVerificationStates, userId, version)
  return (
    <Card title={t('verification.title')}>
      <Loaded state={state}>
        {(states) => (
          <dl className="space-y-2 text-sm">
            {SUBJECTS.map((subject) => (
              <div key={subject} className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-stone-700">{t(`verification.${subject}`)}</dt>
                <dd className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[states[subject]]}`}>
                  {t(`verification.${states[subject]}`)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Loaded>
    </Card>
  )
}
