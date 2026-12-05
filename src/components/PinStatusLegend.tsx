import { useTranslation } from 'react-i18next'
import { PIN_STATUSES, PIN_STATUS_META } from '../services/pinStatus'

/** What the dots of the markers say. Below the map's controls. */
export default function PinStatusLegend() {
  const { t } = useTranslation('map')
  return (
    <ul aria-label={t('status.legend')} className="pointer-events-none absolute left-2.5 top-36 z-[1000] space-y-1 rounded-xl bg-white/95 px-3 py-2 text-xs text-stone-700 shadow ring-1 ring-black/5">
      {PIN_STATUSES.map((status) => (
        <li key={status} className="flex items-center gap-2">
          <span aria-hidden="true" className={`size-2.5 rounded-full ${PIN_STATUS_META[status].dot}`} />
          {t(`status.${status}`)}
        </li>
      ))}
    </ul>
  )
}
