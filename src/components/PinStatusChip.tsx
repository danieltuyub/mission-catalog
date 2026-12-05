import { useTranslation } from 'react-i18next'
import { PIN_STATUS_META } from '../services/pinStatus'
import type { PinStatus } from '../types'

export default function PinStatusChip({ status }: { status: PinStatus }) {
  const { t } = useTranslation('map')
  const meta = PIN_STATUS_META[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.chip}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${meta.dot}`} />
      {t(`status.${status}`)}
    </span>
  )
}
