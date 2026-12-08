import { useEffect, useState, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import BackLink from '../components/BackLink'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../hooks/useAuth'
import { useAdminApplicationId, useAdminSection, useAdminValidationId, type AdminSection } from '../hooks/useRoute'
import { useUnreadContacts } from '../hooks/useUnreadContacts'
import { adminTabsFor } from '../services/adminTabs'
import { countPendingApplications } from '../services/applications'
import { can, canAnywhere, isAdmin } from '../services/permissions'
import { countPendingRequests } from '../services/pinRequests'
import { countPendingProfilePins } from '../services/profilePins'
import { countPendingRoleRequests } from '../services/roleRequests'
import { listPendingVerifications } from '../services/verifications'
import AdminNav from './admin/AdminNav'
import ApplicationsAdminSection from './admin/ApplicationsAdminSection'
import AuditSection from './admin/AuditSection'
import CatalogsSection from './admin/CatalogsSection'
import ContactInboxSection from './admin/ContactInboxSection'
import EmailsSection from './admin/EmailsSection'
import HomePageSection from './admin/HomePageSection'
import HomeSection from './admin/HomeSection'
import ModerationSection from './admin/ModerationSection'
import PinsSection from './admin/PinsSection'
import ProjectsAdminSection from './admin/ProjectsAdminSection'
import RequestsPanel from './admin/RequestsPanel'
import ZonesSection from './admin/ZonesSection'
import RolesSection from './admin/RolesSection'
import UsersSection from './admin/UsersSection'
import ValidationsSection from './admin/ValidationsSection'
import ZoneLegend from './admin/ZoneLegend'

const CONTENT: Record<Exclude<AdminSection, 'inicio'>, ComponentType> = {
  solicitudes: RequestsPanel,
  postulaciones: ApplicationsAdminSection,
  validaciones: ValidationsSection,
  pines: PinsSection,
  proyectos: ProjectsAdminSection,
  usuarios: UsersSection,
  roles: RolesSection,
  zonas: ZonesSection,
  portada: HomePageSection,
  catalogos: CatalogsSection,
  mensajes: ModerationSection,
  contacto: ContactInboxSection,
  correos: EmailsSection,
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
  const reviewsPins = canAnywhere(auth, 'pins.approve')
  const reviewsProfilePins = canAnywhere(auth, 'profiles.authorize_pin')
  const reviewsRoles = isAdmin(auth)
  /** Null until counted. */
  const [pending, setPending] = useState<number | null>(null)
  const unreadContacts = useUnreadContacts()
  const verifierId = canAnywhere(auth, 'profiles.verify') ? auth.userId : null
  const verifiesInZones = !can(auth, 'profiles.verify')
  const reviewing = useAdminValidationId()
  const zoned = !isAdmin(auth) && Object.keys(auth.zones ?? {}).length > 0
  /** Profiles waiting for a verification; null until counted. */
  const [unverified, setUnverified] = useState<number | null>(null)

  const reviewsApplications = canAnywhere(auth, 'projects.update_any')
  const openApplication = useAdminApplicationId()
  /** Applications waiting for an answer; null until counted. */
  const [applications, setApplications] = useState<number | null>(null)

  // `#/admin`, an unknown section or one this account cannot open: go to the first one it can.
  useEffect(() => {
    if (!section && first) window.location.replace(`#/admin/${first}`)
  }, [section, first])

  // The count of "Solicitudes": refreshed whenever the section changes.
  useEffect(() => {
    let cancelled = false
    Promise.all([
      reviewsPins ? countPendingRequests() : 0,
      reviewsProfilePins ? countPendingProfilePins() : 0,
      reviewsRoles ? countPendingRoleRequests() : 0,
    ]).then(
      (counts) => !cancelled && setPending(counts.reduce((sum, n) => sum + n, 0)),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [section, reviewsPins, reviewsProfilePins, reviewsRoles])

  // The count of "Postulaciones": also refreshed on leaving an application.
  useEffect(() => {
    if (!reviewsApplications) return
    let cancelled = false
    countPendingApplications().then(
      (n) => !cancelled && setApplications(n),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [section, openApplication, reviewsApplications])

  // The count of "Validaciones": also refreshed on leaving a reviewed profile.
  useEffect(() => {
    if (!verifierId) return
    let cancelled = false
    listPendingVerifications(verifierId, verifiesInZones).then(
      (rows) => !cancelled && setUnverified(rows.length),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [section, reviewing, verifierId, verifiesInZones])

  if (!section) return null
  const Content = section === 'inicio' ? null : CONTENT[section]

  return (
    <div className="mx-auto w-[94%] pb-10 md:w-4/5">
      <PageHeader title={t('title')} badge={zoned && auth.userId && <ZoneLegend userId={auth.userId} />}>
        <BackLink href="#/cuenta">{t('title', { ns: 'account' })}</BackLink>
      </PageHeader>
      <div className="lg:flex lg:gap-6">
        <AdminNav
          tabs={tabs}
          current={section}
          badges={{
            solicitudes: { count: pending ?? 0, label: t('pending', { count: pending ?? 0 }) },
            postulaciones: { count: applications ?? 0, label: t('pendingApplications', { count: applications ?? 0 }) },
            validaciones: { count: unverified ?? 0, label: t('pendingValidations', { count: unverified ?? 0 }) },
            contacto: { count: unreadContacts, label: t('pendingContacts', { count: unreadContacts }) },
          }}
        />
        <div className="min-w-0 flex-1">{Content ? <Content /> : <HomeSection pending={pending} applications={applications} unverified={unverified} unreadContacts={unreadContacts} />}</div>
      </div>
    </div>
  )
}
