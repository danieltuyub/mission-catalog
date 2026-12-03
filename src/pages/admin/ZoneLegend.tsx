import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { listMyZones, zoneName } from '../../services/zones'
import Icon from './Icon'

/** Names shown before the rest is only counted. */
const SHOWN = 2

/** Beside the panel's title, for who holds something in zones: which ones. */
export default function ZoneLegend({ userId }: { userId: string }) {
  const { t } = useTranslation('admin')
  const { data } = useLoad(listMyZones, userId)
  if (!data?.length) return null
  const names = data.map(zoneName).sort((a, b) => a.localeCompare(b))
  const full = t('zones.yours', { zones: names.join(', ') })
  return (
    <p title={full} className="flex min-w-0 items-center gap-1 self-end pb-1 text-[13px] text-stone-500">
      <Icon name="pines" className="size-3.5 shrink-0" />
      <span className="sr-only">{full}</span>
      <span aria-hidden="true" className="truncate">
        {names.slice(0, SHOWN).join(', ')}
        {names.length > SHOWN && ` +${names.length - SHOWN}`}
      </span>
    </p>
  )
}
