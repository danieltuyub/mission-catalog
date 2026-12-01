import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { can, isAdmin } from '../../services/permissions'
import PinRequestsSection from './PinRequestsSection'
import ProfilePinRequestsSection from './ProfilePinRequestsSection'
import RoleRequestsSection from './RoleRequestsSection'
import { Chips } from './ui'

const CONTENT = { pins: PinRequestsSection, profilePins: ProfilePinRequestsSection, roles: RoleRequestsSection }
type Kind = keyof typeof CONTENT

/**
 * "Solicitudes": map pins (`pins.approve`), profile pins (`profiles.authorize_pin`) and roles (admins),
 * each for whoever may review it.
 */
export default function RequestsPanel() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const allowed: Record<Kind, boolean> = {
    pins: can(auth, 'pins.approve'),
    profilePins: can(auth, 'profiles.authorize_pin'),
    roles: isAdmin(auth),
  }
  const kinds = (Object.keys(CONTENT) as Kind[]).filter((k) => allowed[k])
  const [chosen, setChosen] = useState<Kind | null>(null)
  const kind = chosen && allowed[chosen] ? chosen : kinds[0]
  if (!kind) return null
  const Content = CONTENT[kind]
  if (kinds.length === 1) return <Content />
  return (
    <div className="space-y-6">
      <Chips label={t('requestKinds.label')} value={kind} onChange={setChosen} options={kinds.map((id) => ({ id, label: t(`requestKinds.${id}`) }))} />
      <Content />
    </div>
  )
}
