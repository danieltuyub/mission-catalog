import { useEffect, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import BackLink from '../components/BackLink'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../hooks/useAuth'
import { useAdminSection, type AdminSection } from '../hooks/useRoute'
import { useUnreadContacts } from '../hooks/useUnreadContacts'
import { adminTabsFor } from '../services/adminTabs'
import { can, isAdmin } from '../services/permissions'
import { countPendingRequests } from '../services/pinRequests'
import { countPendingRoleRequests } from '../services/roleRequests'
import AdminNav from './admin/AdminNav'
import AuditSection from './admin/AuditSection'
import CatalogsSection from './admin/CatalogsSection'
import ContactInboxSection from './admin/ContactInboxSection'
import HomeSection from './admin/HomeSection'
import ModerationSection from './admin/ModerationSection'
import PinsSection from './admin/PinsSection'
import ProjectsAdminSection from './admin/ProjectsAdminSection'
import RequestsPanel from './admin/RequestsPanel'
import RolesSection from './admin/RolesSection'
import UsersSection from './admin/UsersSection'

const CONTENT: Record<Exclude<AdminSection, 'inicio'>, ComponentType> = {
  solicitudes: RequestsPanel,
  pines: PinsSection,
  proyectos: ProjectsAdminSection,
  usuarios: UsersSection,
  roles: RolesSection,
  catalogos: CatalogsSection,
  mensajes: ModerationSection,
  contacto: ContactInboxSection,
  auditoria: AuditSection,
}

/** The admin panel, one menu entry per permission. Wrapped in `RequireAuth` (any of them) by the router. */
export default function AdminPage() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const requested = useAdminSection()
  const tabs = adminTabsFor(auth)
  const section = tabs.some((tab) => tab.id === requested) ? requested : null
  const first = tabs[0]?.id
  const reviewsPins = can(auth, 'pins.approve')
  const reviewsRoles = isAdmin(auth)
  /** Null until counted. */
  const [pending, setPending] = useState<number | null>(null)
  const unreadContacts = useUnreadContacts()

  // `#/admin`, an unknown section or one this account cannot open: go to the first one it can.
  useEffect(() => {
    if (!section && first) window.location.replace(`#/admin/${first}`)
  }, [section, first])

  // The count of "Solicitudes": refreshed whenever the section changes.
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
  const Content = section === 'inicio' ? null : CONTENT[section]

  return (
    <div className="mx-auto w-[94%] pb-10 md:w-4/5">
      <PageHeader title={t('title')}>
        <BackLink href="#/cuenta">{t('title', { ns: 'account' })}</BackLink>
      </PageHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 lg:grid-cols-[3.5rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)]">
        <AdminNav
          tabs={tabs}
          current={section}
          badges={{
            solicitudes: { count: pending ?? 0, label: t('pending', { count: pending ?? 0 }) },
            contacto: { count: unreadContacts, label: t('pendingContacts', { count: unreadContacts }) },
          }}
        />
        <div className="min-w-0">{Content ? <Content /> : <HomeSection pending={pending} unreadContacts={unreadContacts} />}</div>
      </div>
    </div>
  )
}
