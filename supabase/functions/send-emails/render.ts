// The message itself: pure, so the app's tests cover it. Templates are plain text; the layout and the footer
// are fixed here, and everything that comes from data is escaped.

export interface Template {
  locale: string
  subject: string
  body: string
  button: string
  /** The recipient's first name. */
  name: string
  /** Values for `{{...}}`, and `path`: where the button leads inside the app (`#/...`). */
  data: Record<string, unknown>
}

export interface Message {
  subject: string
  text: string
  html: string
}

const FOOTER: Record<string, string> = {
  es: 'Recibes este correo porque tienes una cuenta en este sitio.',
  en: 'You receive this email because you have an account on this site.',
}

const escapeHtml = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** `{{key}}` by its value; unknown or non-text values leave nothing. */
export function fill(text: string, values: Record<string, unknown>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const value = Object.hasOwn(values, key) ? values[key] : ''
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  })
}

/** The button's address, always inside the app. */
export function link(appUrl: string, path: unknown): string {
  const base = appUrl.replace(/\/+$/, '')
  return typeof path === 'string' && path.startsWith('#/') ? `${base}/${path}` : base
}

export function renderEmail(template: Template, appUrl: string): Message {
  const values = { ...template.data, name: template.name }
  const subject = fill(template.subject, values).replace(/\s+/g, ' ').trim()
  const body = fill(template.body, values)
  const href = link(appUrl, template.data.path)
  const footer = FOOTER[template.locale] ?? FOOTER.es
  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${escapeHtml(p).replaceAll('\n', '<br>')}</p>`)
    .join('')
  const button = template.button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:999px">${escapeHtml(template.button)}</a></p>`
    : ''
  return {
    subject,
    text: [body, template.button ? `${template.button}: ${href}` : '', '—', footer].filter(Boolean).join('\n\n'),
    html: `<!doctype html><html lang="${escapeHtml(template.locale)}"><body style="margin:0;padding:24px;background:#f8f8f6;font-family:Arial,sans-serif;color:#1f2937"><div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">${paragraphs}${button}<p style="margin:32px 0 0;font-size:12px;color:#78716c">${escapeHtml(footer)}</p></div></body></html>`,
  }
}

/** With an allow list (development), only those addresses receive anything. */
export function allowed(email: string, onlyTo: string | undefined): boolean {
  const list = (onlyTo ?? '').split(',').map((a) => a.trim().toLowerCase()).filter(Boolean)
  return list.length === 0 || list.includes(email.trim().toLowerCase())
}
