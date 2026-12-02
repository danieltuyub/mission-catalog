import { describe, expect, it } from 'vitest'
import type { Pin, PinRequest } from '../types'
import { differences } from './pinEditDiff'

const pin = {
  id: 'p1',
  title: 'Casa',
  description: 'Vieja',
  country: 'México',
  region: 'Yucatán',
  city: 'Mérida',
  languages: ['es'],
  kind: 'family',
  image_path: 'a.webp',
} as Pin
const request = {
  pin_id: 'p1',
  title: 'Casa',
  description: 'Vieja',
  country: 'México',
  region: 'Yucatán',
  city: 'Mérida',
  languages: ['es'],
  kind: 'family',
  image_path: null,
  remove_image: false,
} as PinRequest

describe('differences', () => {
  it('lists nothing when nothing changes', () => {
    expect(differences(request, pin)).toEqual([])
  })

  it('lists only what changes, with what the pin says now', () => {
    const found = differences({ ...request, title: 'Casa nueva', city: 'Valladolid', kind: 'church', languages: ['es', 'qu'] }, pin)
    expect(found.map((d) => d.field)).toEqual(['title', 'place', 'kind', 'languages'])
    expect(found[0]).toEqual({ field: 'title', before: 'Casa', after: 'Casa nueva' })
    expect(found[1]).toMatchObject({ before: 'Mérida, Yucatán, México', after: 'Valladolid, Yucatán, México' })
    expect(found[3].after).toBe('Español, Quechua')
  })

  it('tells a new photo from a removed one', () => {
    expect(differences({ ...request, image_path: 'u1/n.webp' }, pin)).toEqual([{ field: 'photo', photo: true, before: 'photoHas', after: 'photoNew' }])
    expect(differences({ ...request, remove_image: true }, pin)).toEqual([{ field: 'photo', photo: true, before: 'photoHas', after: 'photoRemoved' }])
    expect(differences({ ...request, remove_image: true }, { ...pin, image_path: null })[0].before).toBe('photoNone')
  })

  it('shows everything as new when the pin cannot be read', () => {
    expect(differences(request, undefined).map((d) => d.field)).toEqual(['title', 'description', 'place', 'kind', 'languages'])
  })
})
