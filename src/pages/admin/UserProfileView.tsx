import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import BackLink from '../../components/BackLink'
import ProfileCards from '../../components/profile/ProfileCards'
import { useProfile } from '../../hooks/useProfile'
import { Empty, LoadError, Loading } from './ui'

/** `#/admin/usuarios/<id>`: another user's profile. Shows their name, never their email. */
export default function UserProfileView({ userId }: { userId: string }) {
  const { t } = useTranslation('profile')
  const { profile, loading, error } = useProfile(userId)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const name = profile ? `${profile.first_name} ${profile.last_name}`.trim() || t('view.noName') : ''

  return (
    <section aria-label={t('view.title', { name })} className="flex flex-col items-start gap-4">
      <BackLink href="#/admin/usuarios">{t('view.back')}</BackLink>
      {loading ? (
        <Loading />
      ) : error ? (
        <LoadError message={error} />
      ) : !profile ? (
        <Empty>{t('view.notFound')}</Empty>
      ) : (
        <>
          <h2 className="text-lg font-semibold text-brand-primary">{t('view.title', { name })}</h2>
          <div className="w-full">
            <ProfileCards userId={userId} />
          </div>
        </>
      )}
    </section>
  )
}
