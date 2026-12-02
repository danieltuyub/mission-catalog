import { languageLabel } from './languages'
import { kindLabel } from './pinKinds'
import { placeLabel } from './pinPlace'
import type { Pin, PinRequest } from '../types'

type Field = 'title' | 'description' | 'place' | 'kind' | 'languages' | 'photo'

export interface Difference {
  field: Field
  /** Plain text, or the key of a photo state (`photoHas`, `photoNone`, `photoNew`, `photoRemoved`). */
  before: string
  after: string
  photo?: boolean
}

/**
 * What a change proposes that the pin does not already have. Without the pin (it could not be read) the
 * "before" column is empty.
 */
export function differences(request: PinRequest, pin: Pin | undefined): Difference[] {
  const found: Difference[] = []
  const add = (field: Field, before: string, after: string) => before !== after && found.push({ field, before, after })
  add('title', pin?.title ?? '', request.title)
  add('description', pin?.description ?? '', request.description)
  add('place', pin ? placeLabel(pin) : '', placeLabel(request))
  add('kind', pin ? kindLabel(pin.kind) : '', kindLabel(request.kind))
  add('languages', (pin?.languages ?? []).map(languageLabel).join(', '), request.languages.map(languageLabel).join(', '))
  if (request.image_path || request.remove_image) {
    found.push({
      field: 'photo',
      photo: true,
      before: pin?.image_path ? 'photoHas' : 'photoNone',
      after: request.image_path ? 'photoNew' : 'photoRemoved',
    })
  }
  return found
}
