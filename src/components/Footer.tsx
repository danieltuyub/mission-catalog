import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { openFromTop } from '../services/scrollTop'

const LINKS = [
  { href: '#/inicio', key: 'nav.home' },
  { href: '#/mapa', key: 'nav.map' },
  { href: '#/proyectos', key: 'nav.projects' },
  { href: '#/contacto', key: 'nav.contact' },
] as const

const YEAR = new Date().getFullYear()

interface Props {
  /**
   * `home`: full width under the home page's bands, with the invitation to write to us.
   * `card`: the block of the other pages, rounded on top and resting on the bottom edge.
   */
  variant?: 'home' | 'card'
}

const quiet = 'text-brand-blush/70 transition-colors hover:text-white'
const EMAIL = 'hey@danieltuyub.com'

export default function Footer({ variant = 'card' }: Props) {
  const { t } = useTranslation()
  // Signed-in users (admins read the messages) have no use for the contact form: it is for visitors.
  const signedIn = !!useAuth().email
  const home = variant === 'home'
  const invite = home && !signedIn
  const links = signedIn ? LINKS.filter((l) => l.href !== '#/contacto') : LINKS

  return (
    <footer className={home ? 'bg-brand-primary' : 'pt-5'}>
      <div
        className={`mx-auto px-6 text-brand-blush md:px-12 ${
          home ? `pb-8 md:w-4/5 md:px-0 ${invite ? 'pt-14 md:pt-16' : 'pt-10 md:pt-12'}` : 'rounded-t-3xl bg-brand-primary pb-8 pt-10 md:w-4/5 md:pt-12'
        }`}
      >
        {invite && (
          <div className="text-center">
            <p className="mx-auto max-w-2xl text-lg leading-relaxed">{t('footer.pitch')}</p>
            <a
              href="#/contacto"
              className="mt-8 inline-block rounded-full bg-brand-blush px-6 py-2 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-sage"
            >
              {t('footer.contactUs')}
            </a>
          </div>
        )}

        <div className={`grid gap-10 text-center text-sm md:grid-cols-3 md:text-left ${invite ? 'mt-14 border-t border-white/10 pt-10' : ''}`}>
          <div>
            <p className="font-medium text-white">Mission Catalog</p>
            <p className={`mx-auto max-w-xs ${invite ? 'mt-2' : 'mt-3'} text-brand-blush/70 md:mx-0 md:max-w-none`}>
              {t('footer.about')}
            </p>
          </div>

          <nav aria-label={t('footer.label')} className="md:justify-self-center">
            <ul className={invite ? 'space-y-2' : 'space-y-3'}>
              {links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} onClick={l.href === '#/inicio' ? openFromTop : undefined} className={quiet}>
                    {t(l.key)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="md:justify-self-end md:text-right">
            <a href={`mailto:${EMAIL}`} className={quiet}>
              {EMAIL}
            </a>
            <p className={`${invite ? 'mt-2' : 'mt-3'} text-brand-blush/70`}>{t('footer.place')}</p>
          </div>
        </div>

        <p className={`border-t border-white/10 text-center text-xs text-brand-blush/50 ${invite ? 'mt-10 pt-6' : 'mt-12 pt-8'}`}>
          © {YEAR} Mission Catalog
        </p>
      </div>
    </footer>
  )
}
