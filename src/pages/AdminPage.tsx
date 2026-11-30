import { useEffect, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import BackLink from '../components/BackLink'
import PageHeader from '../components/PageHeader'
import PanelTabs from '../components/PanelTabs'
import { useAuth } from '../hooks/useAuth'
import { useAdminSection, type AdminSection } from '../hooks/useRoute'
import { useUnreadContacts } from '../hooks/useUnreadContacts'
import { adminTabsFor } from '../services/adminTabs'
import { can, isAdmin } from '../services/permissions'
import { countPendingRequests } from '../services/pinRequests'
import { countPendingRoleRequests } from '../services/roleRequests'
import AuditSection from './admin/AuditSection'
import ContactInboxSection from './admin/ContactInboxSection'
import ModerationSection from './admin/ModerationSection'
import PinsSection from './admin/PinsSection'
import ProjectsAdminSection from './admin/ProjectsAdminSection'
import RequestsPanel from './admin/RequestsPanel'
import RolesSection from './admin/RolesSection'
import UsersSection from './admin/UsersSection'

const CONTENT: Record<AdminSection, ComponentType> = {
  solicitudes: RequestsPanel,
  pines: PinsSection,
  proyectos: ProjectsAdminSection,
  usuarios: UsersSection,
  roles: RolesSection,
  mensajes: ModerationSection,
  contacto: ContactInboxSection,
  auditoria: AuditSection,
}

function CountBadge({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null
  return (
    <span aria-label={label} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white">
      {count > 9 ? '9+' : count}
    </span>
  )
}

/** The admin panel, one tab per permission. Wrapped in `RequireAuth` (any of them) by the router. */
export default function AdminPage() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const requested = useAdminSection()
  const tabs = adminTabsFor(auth)
  const section = tabs.some((tab) => tab.id === requested) ? requested : null
  const first = tabs[0]?.id
  const reviewsPins = can(auth, 'pins.approve')
  const reviewsRoles = isAdmin(auth)
  const [pending, setPending] = useState(0)
  const unreadContacts = useUnreadContacts()

  // `#/admin`, an unknown section or one this account cannot open: go to the first one it can.
  useEffect(() => {
    if (!section && first) window.location.replace(`#/admin/${first}`)
  }, [section, first])

  // The badge on "Solicitudes": refreshed whenever the section changes.
  useEffect(() => {
    let cancelled = false
    Promise.all([reviewsPins ? countPendingRequests() : 0, reviewsRoles ? countPendingRoleRequests() : 0]).then(
      ([pins, roles]) => !cancelled && setPending(pins + roles),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [section, reviewsPins, reviewsRoles])

  if (!section) return null
  const Content = CONTENT[section]

  return (
    <div className="mx-auto w-[94%] pb-10 md:w-4/5">
      <PageHeader title={t('title')}>
        <BackLink href="#/cuenta">{t('title', { ns: 'account' })}</BackLink>
      </PageHeader>
      <PanelTabs
        label={t('title')}
        base="admin"
        current={section}
        tabs={tabs.map(({ id }) => ({
          id,
          label: t(`tabs.${id}`),
          badge:
            id === 'solicitudes' ? (
              <CountBadge count={pending} label={t('pending', { count: pending })} />
            ) : id === 'contacto' ? (
              <CountBadge count={unreadContacts} label={t('pendingContacts', { count: unreadContacts })} />
            ) : undefined,
        }))}
      />
      <Content />
    </div>
  )
}
