import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { can, isAdmin } from '../../services/permissions'
import PinRequestsSection from './PinRequestsSection'
import RoleRequestsSection from './RoleRequestsSection'
import { Chips } from './ui'

/** "Solicitudes": pin requests (`pins.approve`) and role requests (admins), each for whoever may review it. */
export default function RequestsPanel() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const pins = can(auth, 'pins.approve')
  const roles = isAdmin(auth)
  const [kind, setKind] = useState<'pins' | 'roles'>('pins')
  if (!pins || !roles) return roles ? <RoleRequestsSection /> : <PinRequestsSection />
  return (
    <div className="space-y-6">
      <Chips
        label={t('requestKinds.label')}
        value={kind}
        onChange={setKind}
        options={[
          { id: 'pins', label: t('requestKinds.pins') },
          { id: 'roles', label: t('requestKinds.roles') },
        ]}
      />
      {kind === 'pins' ? <PinRequestsSection /> : <RoleRequestsSection />}
    </div>
  )
}
