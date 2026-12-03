import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { useLoad } from '../hooks/useLoad'
import { currentLanguage, tError } from '../i18n'
import { card, dateFormat, ghostButton, inputClass, primaryButton } from '../pages/admin/styles'
import { Empty, LoadError, Loading } from '../pages/admin/ui'
import { getApplication, isActive, MAX_DECISION_NOTE, reviewApplication, type ApplicationDetails, type ApplicationStatus } from '../services/applications'
import { projectUrl } from '../services/editOrigin'
import { sendReply } from '../services/messages'
import { can } from '../services/permissions'
import { getSkillChoices } from '../services/profileDetails'
import { getProjectSkillChoices } from '../services/projectSkills'
import { showToast } from '../services/toast'
import { APPLICATION_CHIP } from './applicationStatus'
import BackLink from './BackLink'
import MessageComposer from './MessageComposer'
import ProfileCards from './profile/ProfileCards'

const heading = 'text-xs font-semibold uppercase tracking-wide text-stone-500'
const link = 'text-brand-primary underline underline-offset-2'

/** "N de M": how many of the skills the project asks for the applicant has. Nothing while it asks for none. */
function Match({ projectId, userId }: { projectId: string; userId: string }) {
  const { t } = useTranslation('project')
  const wanted = useLoad(getProjectSkillChoices, projectId)
  const held = useLoad(getSkillChoices, userId)
  const error = wanted.error ?? held.error
  if (error)
    return (
      <p role="alert" className="text-sm text-red-700">
        {error}
      </p>
    )
  if (!wanted.data?.selected.length || !held.data) return null
  const asked = wanted.data.catalog.filter((s) => wanted.data!.selected.includes(s.id))
  const has = (id: string) => held.data!.selected.includes(id)

  return (
    <div className={`${card} space-y-3`}>
      <h3 className={heading}>{t('review.match', { count: asked.filter((s) => has(s.id)).length, total: asked.length })}</h3>
      <ul className="flex flex-wrap gap-2 text-[13px]">
        {asked.map((s) => (
          <li key={s.id} className={`rounded-full px-3 py-1 ${has(s.id) ? 'bg-green-100 text-green-800' : 'bg-stone-100 text-stone-600'}`}>
            {currentLanguage() === 'en' ? s.nameEn : s.nameEs}
            <span className="sr-only"> ({t(has(s.id) ? 'review.has' : 'review.lacks')})</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** How to reach the applicant: a message inside the app, and whatever they left. */
function Contact({ application }: { application: ApplicationDetails }) {
  const { t } = useTranslation('project')
  const auth = useAuth()
  const [writing, setWriting] = useState(false)
  const close = useCallback(() => setWriting(false), [])
  const { phone, email } = application.contact ?? { phone: '', email: '' }

  async function send(body: string) {
    await sendReply({ otherId: application.userId, projectId: application.projectId, pinId: null }, body)
    setWriting(false)
    showToast(t('review.messageSent'))
  }

  return (
    <div className={`${card} space-y-3 text-sm`}>
      <h3 className={heading}>{t('review.contact')}</h3>
      {phone && (
        <p>
          <a href={`tel:${phone.replace(/\s/g, '')}`} className={link}>
            {phone}
          </a>
        </p>
      )}
      {email && (
        <p>
          <a href={`mailto:${email}`} className={`${link} break-all`}>
            {email}
          </a>
        </p>
      )}
      {!phone && !email && <p className="text-stone-500">{t('review.noContact')}</p>}
      {can(auth, 'messages.send') && (
        <button type="button" onClick={() => setWriting(true)} className={ghostButton}>
          {t('review.message')}
        </button>
      )}
      {writing && <MessageComposer projectName={application.projectName ?? ''} onSend={send} onCancel={close} />}
    </div>
  )
}

/** Approve or reject what waits; revert an earlier decision. */
function Decision({ application, onDone }: { application: ApplicationDetails; onDone: (error: string | null) => void }) {
  const { t } = useTranslation('project')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { status } = application

  async function decide(approve: boolean) {
    if (!approve && !note.trim()) return setError(tError('noteRequired'))
    setBusy(true)
    setError(null)
    try {
      await reviewApplication(application.id, approve, note, status)
      setNote('')
      onDone(null)
    } catch (e) {
      // What is on screen may be old: read it again, keeping the reason in sight.
      onDone(e instanceof Error ? e.message : tError('reviewFailed'))
    }
    setBusy(false)
  }

  return (
    <div className={`${card} space-y-3`}>
      <label className="block text-sm text-gray-700">
        {t('review.note')}
        <textarea
          rows={3}
          maxLength={MAX_DECISION_NOTE}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${inputClass} mt-1 h-auto w-full py-2`}
        />
      </label>
      <p className="text-xs text-stone-500">{t('review.noteHint')}</p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {status !== 'rejected' && (
          <button type="button" disabled={busy} onClick={() => void decide(false)} className={`${ghostButton} text-red-700`}>
            {t('review.reject')}
          </button>
        )}
        {status !== 'approved' && (
          <button type="button" disabled={busy} onClick={() => void decide(true)} className={primaryButton}>
            {t('review.approve')}
          </button>
        )}
      </div>
    </div>
  )
}

function History({ application }: { application: ApplicationDetails }) {
  const { t } = useTranslation('project')
  const name = (status: ApplicationStatus) => t(`apply.status.${status}`)
  return (
    <div className={`${card} space-y-3`}>
      <h3 className={heading}>{t('review.history')}</h3>
      <ol className="space-y-3 text-sm">
        {application.history.map((e, i) => (
          <li key={i}>
            <p className="text-stone-800">{e.from ? `${name(e.from)} → ${name(e.to)}` : name(e.to)}</p>
            <p className="text-xs text-stone-500">
              {[e.actorName, dateFormat.format(new Date(e.createdAt))].filter(Boolean).join(' · ')}
            </p>
            {e.note && <p className="whitespace-pre-line text-stone-600">{e.note}</p>}
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * One application, for who reviews it: message, skills, contact, decision, history and, while it waits or was
 * approved, the applicant's sheet to read. `back` is the list it came from.
 */
export default function ApplicationDetail({ applicationId, back }: { applicationId: string; back: string }) {
  const { t } = useTranslation('project')
  const [result, setResult] = useState<{ data?: ApplicationDetails | null; error?: string } | null>(null)
  const [version, setVersion] = useState(0)
  /** Why the last decision was refused, when reading again changes what is on screen. */
  const [refused, setRefused] = useState<string | null>(null)
  const reload = () => setVersion((v) => v + 1)

  useEffect(() => {
    let cancelled = false
    getApplication(applicationId).then(
      (data) => !cancelled && setResult({ data }),
      (e: unknown) => !cancelled && setResult({ error: e instanceof Error ? e.message : tError('loadApplications') }),
    )
    return () => {
      cancelled = true
    }
  }, [applicationId, version])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const a = result?.data
  const name = a?.applicantName || t('view.noName', { ns: 'profile' })

  return (
    <section aria-label={a ? t('review.title', { name }) : t('review.loadingTitle')} className="flex flex-col items-start gap-4">
      <BackLink href={back}>{t('review.back')}</BackLink>
      {!result ? (
        <Loading />
      ) : result.error ? (
        <LoadError message={result.error} onRetry={() => (setResult(null), reload())} />
      ) : !a ? (
        <Empty>{t('review.notFound')}</Empty>
      ) : (
        <div className="w-full space-y-4">
          <div>
            <h2 className="flex flex-wrap items-center gap-3 text-lg font-semibold text-brand-primary">
              {t('review.title', { name })}
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${APPLICATION_CHIP[a.status]}`}>{t(`apply.status.${a.status}`)}</span>
            </h2>
            <p className="text-sm text-stone-500">
              <a href={projectUrl(a.projectId)} className="hover:underline">
                {a.projectName}
              </a>
              {' · '}
              {dateFormat.format(new Date(a.createdAt))}
            </p>
          </div>
          {refused && (
            <p role="alert" className="text-sm text-red-700">
              {refused}
            </p>
          )}
          <div className={`${card} space-y-2`}>
            <h3 className={heading}>{t('review.presentation')}</h3>
            <p className="whitespace-pre-line break-words text-sm text-stone-800">{a.message}</p>
          </div>
          {isActive(a.status) && (
            <>
              <Match projectId={a.projectId} userId={a.userId} />
              <Contact application={a} />
            </>
          )}
          {a.status !== 'withdrawn' && (
            <Decision
              key={a.status}
              application={a}
              onDone={(error) => {
                setRefused(error)
                reload()
              }}
            />
          )}
          <History application={a} />
          {isActive(a.status) ? (
            <ProfileCards userId={a.userId} viewOnly />
          ) : (
            <p className="text-sm text-stone-500">{t('review.sheetClosed')}</p>
          )}
        </div>
      )}
    </section>
  )
}
