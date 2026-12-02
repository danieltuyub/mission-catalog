import { describe, expect, it } from 'vitest'
import seed from '../../supabase/migrations/20261215000000_countries.sql?raw'
import source from './countries.ts?raw'

describe('countries table', () => {
  it('is seeded with the codes the app offers', () => {
    const offered = source.match(/'(AD AE [A-Z ]+)'/)![1].split(' ')
    const seeded = [...seed.matchAll(/^ {2}\('([A-Z]{2})', /gm)].map((m) => m[1])
    // A new code needs a new migration that adds it, and this list read from both.
    expect(seeded).toEqual(offered)
  })
})
