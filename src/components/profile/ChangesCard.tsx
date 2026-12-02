import { Fragment, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { currentLanguage } from '../../i18n'
import { dateFormat } from '../../pages/admin/styles'
import { Chips } from '../../pages/admin/ui'
import type { ProfileReview, ReviewSkill, Revision } from '../../services/profileReview'
import { diffWords } from '../../services/textDiff'
import { Card } from './ui'

// A sign besides the color, and a strike through what is gone.
const ADDED = 'rounded bg-green-100 px-0.5 text-green-900 no-underline'
const REMOVED = 'rounded bg-rose-100 px-0.5 text-rose-900 line-through'

function Sign({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="mr-0.5 inline-block font-semibold">
      {children}
    </span>
  )
}

function Block({
  title,
  revision,
  changed,
  children,
}: {
  title: string
  revision: Revision<unknown>
  changed: boolean
  children: ReactNode
}) {
  const { t } = useTranslation('profile')
  const date = dateFormat.format(new Date(revision.verifiedAt))
  const note = revision.before === null ? 'changes.noCopy' : changed ? 'changes.since' : 'changes.unchanged'
  return (
    <div role="group" aria-label={title} className="space-y-2">
      <h3 className="text-sm font-medium text-stone-700">{title}</h3>
      <p className="text-sm text-amber-900">{t(note, { date })}</p>
      {children}
    </div>
  )
}

function TestimonyChanges({ revision }: { revision: Revision<string> }) {
  const { t } = useTranslation('profile')
  const [view, setView] = useState<'changes' | 'current'>('changes')
  const { before, now } = revision
  const changed = before !== null && before !== now
  return (
    <Block title={t('verification.testimony')} revision={revision} changed={changed}>
      {changed && (
        <Chips
          label={t('changes.view')}
          value={view}
          onChange={setView}
          options={[
            { id: 'changes', label: t('changes.changes') },
            { id: 'current', label: t('changes.current') },
          ]}
        />
      )}
      <p className="whitespace-pre-wrap break-words rounded-md bg-stone-50 p-3 text-sm leading-relaxed text-stone-800">
        {changed && view === 'changes'
          ? diffWords(before, now).map((part, i) => (
              <Fragment key={i}>
                {part.space}
                {part.kind === 'added' ? (
                  <ins className={ADDED}>
                    <Sign>+</Sign>
                    {part.text}
                  </ins>
                ) : part.kind === 'removed' ? (
                  <del className={REMOVED}>
                    <Sign>−</Sign>
                    {part.text}
                  </del>
                ) : (
                  part.text
                )}
              </Fragment>
            ))
          : now}
      </p>
    </Block>
  )
}

function SkillChanges({ revision }: { revision: Revision<ReviewSkill[]> }) {
  const { t } = useTranslation('profile')
  const { before, now } = revision
  const name = (s: ReviewSkill) => (currentLanguage() === 'en' ? s.nameEn : s.nameEs)
  const had = new Set(before?.map((s) => s.id))
  const has = new Set(now.map((s) => s.id))
  // Without a copy nothing counts as added.
  const added = before === null ? [] : now.filter((s) => !had.has(s.id))
  const removed = before?.filter((s) => !has.has(s.id)) ?? []
  const kept = now.filter((s) => !added.includes(s))
  const chip = 'rounded-full px-2.5 py-0.5 text-xs font-medium'
  return (
    <Block title={t('verification.spiritual_skills')} revision={revision} changed={added.length + removed.length > 0}>
      <ul className="flex flex-wrap gap-2">
        {kept.map((s) => (
          <li key={s.id} className={`${chip} bg-stone-100 text-stone-700`}>
            {name(s)}
          </li>
        ))}
        {added.map((s) => (
          <li key={s.id}>
            <ins className={`${chip} ${ADDED} inline-block px-2.5`}>
              <Sign>+</Sign>
              {name(s)}
            </ins>
          </li>
        ))}
        {removed.map((s) => (
          <li key={s.id}>
            <del className={`${chip} ${REMOVED} inline-block px-2.5`}>
              <Sign>−</Sign>
              {name(s)}
            </del>
          </li>
        ))}
      </ul>
    </Block>
  )
}

/** For validators: what changed since the last verification. Nothing when there is nothing to compare. */
export default function ChangesCard({ review: { testimony, spiritualSkills } }: { review: ProfileReview }) {
  const { t } = useTranslation('profile')
  if (!testimony && !spiritualSkills) return null
  return (
    <Card title={t('changes.title')}>
      <div className="space-y-5">
        {testimony && <TestimonyChanges revision={testimony} />}
        {spiritualSkills && <SkillChanges revision={spiritualSkills} />}
      </div>
    </Card>
  )
}
