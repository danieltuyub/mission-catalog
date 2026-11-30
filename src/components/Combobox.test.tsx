import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Combobox from './Combobox'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Opens the list with the input between `top` and `top + 40` of a scrolling area that spans 0 to `end`. */
async function openAt(top: number, end = 500) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return (this.tagName === 'INPUT' ? { top, bottom: top + 40 } : { top: 0, bottom: end }) as DOMRect
  })
  // jsdom lays nothing out: a list taller than its limit.
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(600)
  render(
    <div style={{ overflowY: 'auto' }}>
      <Combobox id="c" text="" onText={vi.fn()} onPick={vi.fn()} options={[{ value: 'es', label: 'Español' }]} inputClassName="" listLabel="Idiomas" aria-label="Idioma" />
    </div>,
  )
  await userEvent.click(screen.getByRole('combobox'))
  return screen.getByRole('listbox')
}

describe('Combobox', () => {
  it('opens downwards when the list fits there', async () => {
    const list = await openAt(100)
    expect(list).not.toHaveClass('bottom-full')
    expect(list).toHaveStyle({ maxHeight: '224px' })
  })

  it('opens upwards when there is more room above', async () => {
    const list = await openAt(400)
    expect(list).toHaveClass('bottom-full')
    expect(list).toHaveStyle({ maxHeight: '224px' })
  })

  it('shrinks to the room it has', async () => {
    // Area 0-300, input 180-220: 172 above and 72 below, once the gap is taken.
    const list = await openAt(180, 300)
    expect(list).toHaveClass('bottom-full')
    expect(list).toHaveStyle({ maxHeight: '172px' })
  })
})
