import { beforeEach, describe, expect, it, vi } from 'vitest'

const from = vi.hoisted(() => vi.fn())
const rpc = vi.hoisted(() => vi.fn())
vi.mock('./supabaseClient', () => ({ supabase: { from, rpc } }))

import { listPendingVerifications } from './verifications'

/** A query that answers `rows` by ranges, whatever the filters. */
function query(rows: unknown[]) {
  const q = {
    select: () => q,
    neq: () => q,
    eq: () => q,
    order: () => q,
    range: (a: number, b: number) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }),
  }
  return q
}

const tables: Record<string, unknown[]> = {}

beforeEach(() => {
  from.mockReset().mockImplementation((name: string) => query(tables[name] ?? []))
})

describe('listPendingVerifications', () => {
  it('lists content without a current verification, never the own', async () => {
    tables.profile_details = [{ user_id: 'a' }, { user_id: 'b' }, { user_id: 'me' }]
    // Two skills of one user count once.
    tables.user_skills = [{ user_id: 'a' }, { user_id: 'a' }, { user_id: 'c' }]
    tables.profile_verifications = [
      { user_id: 'b', subject: 'testimony', invalidated_at: null },
      { user_id: 'a', subject: 'spiritual_skills', invalidated_at: null },
      { user_id: 'c', subject: 'spiritual_skills', invalidated_at: '2026-11-01' },
    ]
    expect(await listPendingVerifications('me')).toEqual([
      { userId: 'a', subjects: ['testimony'], again: [] },
      { userId: 'c', subjects: ['spiritual_skills'], again: ['spiritual_skills'] },
    ])
  })

  it('reads past the row limit of one request', async () => {
    tables.profile_details = Array.from({ length: 1001 }, (_, i) => ({ user_id: `u${i}` }))
    tables.user_skills = []
    tables.profile_verifications = []
    expect(await listPendingVerifications('me')).toHaveLength(1001)
  })

  it('keeps, for who verifies in zones, only the profiles they may verify', async () => {
    tables.profile_details = [{ user_id: 'a' }, { user_id: 'b' }]
    tables.user_skills = []
    tables.profile_verifications = []
    rpc.mockResolvedValue({ data: ['b'], error: null })
    expect((await listPendingVerifications('me', true)).map((p) => p.userId)).toEqual(['b'])
    expect(rpc).toHaveBeenCalledWith('profiles_i_verify', { ids: ['a', 'b'] })
  })
})
