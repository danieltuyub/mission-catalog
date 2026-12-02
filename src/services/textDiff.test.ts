import { describe, expect, it } from 'vitest'
import { diffWords } from './textDiff'

const plain = (before: string, after: string) => diffWords(before, after).map((p) => [p.kind, p.text])

describe('diffWords', () => {
  it('marks replaced and added words', () => {
    expect(plain('Creí en 2019 y sirvo', 'Creí en 2018 y hoy sirvo')).toEqual([
      ['same', 'Creí en'],
      ['removed', '2019'],
      ['added', '2018'],
      ['same', 'y'],
      ['added', 'hoy'],
      ['same', 'sirvo'],
    ])
  })

  it('keeps replaced runs together, the old one first', () => {
    expect(plain('uno dos tres', 'cuatro cinco tres')).toEqual([
      ['removed', 'uno dos'],
      ['added', 'cuatro cinco'],
      ['same', 'tres'],
    ])
  })

  it('separates words that did not have a blank before', () => {
    expect(diffWords('Ayer', 'Hoy').map((p) => p.space + p.text).join('')).toBe('Ayer Hoy')
    expect(diffWords('Ayer fui', 'fui').map((p) => p.space + p.text).join('')).toBe('Ayer fui')
  })

  it('ignores blanks and handles empty texts', () => {
    expect(plain('a  b', 'a\nb')).toEqual([['same', 'a\nb']])
    expect(plain('', 'a')).toEqual([['added', 'a']])
    expect(plain('a', '')).toEqual([['removed', 'a']])
    expect(plain('', '')).toEqual([])
  })
})
