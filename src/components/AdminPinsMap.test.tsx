import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const map = vi.hoisted(() => ({
  fitBounds: vi.fn(),
  flyTo: vi.fn(),
  setView: vi.fn(),
  invalidateSize: vi.fn(),
  getZoom: () => 2,
  getSize: () => ({ x: 400 }),
  getContainer: () => document.body,
}))
// Leaflet needs a real browser: only the calls to the camera matter here.
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TileLayer: () => null,
  Marker: () => null,
  useMap: () => map,
}))

import AdminPinsMap, { type MapPin } from './AdminPinsMap'

/** New arrays on every call, as a list read again gives. */
const pins = (): MapPin[] => [
  { id: 'a', position: [1, 2] },
  { id: 'b', position: [3, 4] },
]
const view = (list: MapPin[], selectedId: string | null) => (
  <AdminPinsMap pins={list} selectedId={selectedId} onSelect={() => {}} visible />
)

beforeEach(() => {
  map.fitBounds.mockClear()
  map.flyTo.mockClear()
})

describe('AdminPinsMap camera', () => {
  it('stays where it is when the same pins are read again', () => {
    const { rerender } = render(view(pins(), 'a'))
    expect(map.fitBounds).toHaveBeenCalledTimes(1)
    expect(map.flyTo).toHaveBeenCalledTimes(1)
    rerender(view(pins(), 'a'))
    expect(map.fitBounds).toHaveBeenCalledTimes(1)
    expect(map.flyTo).toHaveBeenCalledTimes(1)
  })

  it('moves when another pin is chosen, or the pins in view change', () => {
    const { rerender } = render(view(pins(), 'a'))
    rerender(view(pins(), 'b'))
    expect(map.flyTo).toHaveBeenLastCalledWith([3, 4], 13)
    rerender(view(pins().slice(1), 'b'))
    expect(map.fitBounds).toHaveBeenCalledTimes(2)
    expect(map.flyTo).toHaveBeenCalledTimes(2)
  })

  it('fits again to pins that come back after none matched', () => {
    const { rerender } = render(view(pins(), null))
    rerender(view([], null))
    rerender(view(pins(), null))
    expect(map.fitBounds).toHaveBeenCalledTimes(2)
  })
})
