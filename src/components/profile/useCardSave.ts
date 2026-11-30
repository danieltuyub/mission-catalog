import { useState } from 'react'
import { tError } from '../../i18n'

interface Status {
  saving: boolean
  /** Waiting for the user to accept that saving drops a verification. */
  asking: boolean
  error: string | null
  done: boolean
}

const IDLE: Status = { saving: false, asking: false, error: null, done: false }

export interface Save {
  /** True when the user has to be warned first: nothing is written then. */
  needsWarning?: () => Promise<boolean>
  write: () => Promise<void>
}

/** The saving state of one profile card. */
export function useCardSave() {
  const [status, setStatus] = useState<Status>(IDLE)

  async function save({ needsWarning, write }: Save) {
    if (status.saving) return
    setStatus({ ...IDLE, saving: true })
    try {
      if (needsWarning && (await needsWarning())) return setStatus({ ...IDLE, asking: true })
      await write()
      setStatus({ ...IDLE, done: true })
    } catch (e) {
      setStatus({ ...IDLE, error: e instanceof Error ? e.message : tError('actionFailed') })
    }
  }

  return {
    ...status,
    save,
    fail: (error: string) => setStatus({ ...IDLE, error }),
    cancel: () => setStatus(IDLE),
  }
}

export type CardSave = ReturnType<typeof useCardSave>
