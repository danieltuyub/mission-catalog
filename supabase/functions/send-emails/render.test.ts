import { describe, expect, it } from 'vitest'
import { allowed, fill, link, renderEmail } from './render'

const template = { locale: 'es', subject: 'Hola {{name}}', body: 'Tu pin {{title}} fue aprobado.\n\nGracias.', button: 'Ver', name: 'Ana', data: { title: '<b>Pozo</b>', path: '#/mapa' } }

describe('renderEmail', () => {
  it('fills the values and escapes them in the HTML', () => {
    const message = renderEmail(template, 'https://sitio.test/')
    expect(message.subject).toBe('Hola Ana')
    expect(message.text).toContain('Tu pin <b>Pozo</b> fue aprobado.')
    expect(message.text).toContain('Ver: https://sitio.test/#/mapa')
    expect(message.html).toContain('&lt;b&gt;Pozo&lt;/b&gt;')
    expect(message.html).not.toContain('<b>')
    expect(message.html).toContain('href="https://sitio.test/#/mapa"')
  })

  it('keeps line breaks out of the subject, and the button inside the app', () => {
    expect(renderEmail({ ...template, name: 'Ana\r\nBcc: x@y.z' }, 'https://sitio.test').subject).toBe('Hola Ana Bcc: x@y.z')
    expect(link('https://sitio.test', 'https://evil.test')).toBe('https://sitio.test')
    expect(fill('{{nope}}{{constructor}}', {})).toBe('')
  })
})

describe('allowed', () => {
  it('lets everyone through without a list, only the listed with one', () => {
    expect(allowed('a@x.com', undefined)).toBe(true)
    expect(allowed('A@x.com', 'a@x.com, b@x.com')).toBe(true)
    expect(allowed('c@x.com', 'a@x.com')).toBe(false)
  })
})
