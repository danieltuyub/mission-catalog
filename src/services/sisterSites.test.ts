import { describe, expect, it } from 'vitest'
import { siteInitials, siteUrl } from './sisterSites'

describe('sisterSites', () => {
  it('only takes https addresses', () => {
    expect(siteUrl(' https://thelastreformation.com ')).toBe('https://thelastreformation.com/')
    expect(siteUrl('http://example.org')).toBeNull()
    expect(siteUrl('javascript:alert(1)')).toBeNull()
    expect(siteUrl('thelastreformation.com')).toBeNull()
  })

  it('takes up to three initials', () => {
    expect(siteInitials('The Last Reformation')).toBe('TLR')
    expect(siteInitials('  casa   de paz norte ')).toBe('CDP')
  })
})
