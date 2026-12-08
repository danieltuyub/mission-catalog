import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { sendTestEmail, type TestEmailResult } from '../../services/emails'
import { card, primaryButton } from './styles'

const TONE = { sent: 'text-green-700', skipped: 'text-amber-800', failed: 'text-red-700' } as const

/** "Correos": for now, check that the mail server works. */
export default function EmailsSection() {
  const { t } = useTranslation('admin')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<TestEmailResult | null>(null)

  async function test() {
    setBusy(true)
    setResult(null)
    try {
      setResult(await sendTestEmail())
    } catch (e) {
      setResult({ status: 'failed', error: e instanceof Error ? e.message : t('error') })
    }
    setBusy(false)
  }

  return (
    <section aria-label={t('tabs.correos')} className={`${card} max-w-2xl space-y-3`}>
      <h2 className="text-sm font-semibold text-brand-primary">{t('emails.testTitle')}</h2>
      <p className="text-sm text-stone-600">{t('emails.testHint')}</p>
      <button type="button" disabled={busy} onClick={() => void test()} className={primaryButton}>
        {t(busy ? 'emails.sending' : 'emails.send')}
      </button>
      {result && (
        <div role="status" className={`text-sm ${TONE[result.status]}`}>
          <p>{t(`emails.result.${result.status}`, { to: result.to ?? '' })}</p>
          {result.error && <p className="mt-1 break-words font-mono text-xs">{result.error}</p>}
        </div>
      )}
    </section>
  )
}
