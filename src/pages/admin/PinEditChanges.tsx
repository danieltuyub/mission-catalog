import { useTranslation } from 'react-i18next'
import { differences, type Difference } from '../../services/pinEditDiff'
import type { Pin, PinRequest } from '../../types'

/** The proposed changes to a pin, next to what it says now. */
export default function PinEditChanges({ request, pin }: { request: PinRequest; pin: Pin | undefined }) {
  const { t } = useTranslation('admin')
  const changes = differences(request, pin)
  const show = (d: Difference, text: string) => (d.photo ? t(`requests.${text}` as 'requests.photoHas') : text || t('requests.empty'))
  return (
    <div className="mt-3 rounded-lg bg-stone-50 p-3 text-sm">
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{t('requests.changes')}</h4>
      {changes.length === 0 ? (
        <p className="text-stone-500">{t('requests.noChanges')}</p>
      ) : (
        <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)]">
          <div aria-hidden="true" className="hidden text-xs font-medium uppercase tracking-wide text-stone-400 sm:contents">
            <span />
            <span>{t('requests.now')}</span>
            <span>{t('requests.proposed')}</span>
          </div>
          {changes.map((d) => (
            <div key={d.field} className="contents">
              <dt className="font-medium text-stone-700">{t(`requests.fields.${d.field}`)}</dt>
              <dd className="min-w-0 break-words text-stone-500">
                <span className="text-xs text-stone-400 sm:hidden">{t('requests.now')}: </span>
                {show(d, d.before)}
              </dd>
              <dd className="min-w-0 break-words text-stone-800">
                <span className="text-xs text-stone-400 sm:hidden">{t('requests.proposed')}: </span>
                {show(d, d.after)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
