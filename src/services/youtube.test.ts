import { describe, expect, it } from 'vitest'
import { youtubeId } from './youtube'

describe('youtubeId', () => {
  it.each([
    'https://youtu.be/oePQkt3L-uo',
    'youtu.be/oePQkt3L-uo?si=abc',
    'https://www.youtube.com/watch?v=oePQkt3L-uo&t=10',
    'https://m.youtube.com/shorts/oePQkt3L-uo',
    'https://www.youtube.com/embed/oePQkt3L-uo',
    'oePQkt3L-uo',
  ])('reads %s', (input) => {
    expect(youtubeId(input)).toBe('oePQkt3L-uo')
  })

  it.each(['', 'https://vimeo.com/123', 'https://youtube.com/watch?v=short', 'https://evil.com/youtu.be/oePQkt3L-uo'])('rejects "%s"', (input) => {
    expect(youtubeId(input)).toBeNull()
  })
})
