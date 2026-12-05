import { useEffect, useState } from 'react'
import { listHiddenPins, type HiddenPin } from '../services/pinVisibility'

const NONE: ReadonlyMap<string, HiddenPin> = new Map()

/** The hidden pins the viewer is told about. Only a mark: empty while loading or when it cannot be read. */
export function useHiddenPins(): ReadonlyMap<string, HiddenPin> {
  const [hidden, setHidden] = useState(NONE)
  useEffect(() => {
    let cancelled = false
    listHiddenPins().then(
      (map) => !cancelled && setHidden(map),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [])
  return hidden
}
