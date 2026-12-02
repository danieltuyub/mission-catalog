import { describe, expect, it } from 'vitest'
import { ADMIN, CREATOR, SIGNED_OUT, SUBSCRIBER } from '../test/auth'
import { can, canAnywhere, canEditProject, canIn, profileHref } from './permissions'

describe('can', () => {
  it('guests can do nothing', () => {
    expect(can(SIGNED_OUT, 'projects.view_detail')).toBe(false)
  })

  it('checks the listed permissions', () => {
    expect(can(SUBSCRIBER, 'projects.save')).toBe(true)
    expect(can(SUBSCRIBER, 'projects.create')).toBe(false)
    expect(can(CREATOR, 'projects.create')).toBe(true)
  })

  it('admins can do anything', () => {
    expect(can(ADMIN, 'pins.write')).toBe(true)
    expect(can(ADMIN, 'made.up')).toBe(true)
  })
})

describe('canEditProject', () => {
  it('admins edit every project, owned or not', () => {
    expect(canEditProject(ADMIN, { created_by: 'x' })).toBe(true)
    expect(canEditProject(ADMIN, { created_by: null })).toBe(true)
  })

  it('creators edit only their own', () => {
    expect(canEditProject(CREATOR, { created_by: 'creator-1' })).toBe(true)
    expect(canEditProject(CREATOR, { created_by: 'other' })).toBe(false)
    expect(canEditProject(CREATOR, { created_by: null })).toBe(false)
    expect(canEditProject(CREATOR, {})).toBe(false)
  })

  it('subscribers and guests edit nothing', () => {
    expect(canEditProject(SUBSCRIBER, { created_by: 'sub-1' })).toBe(false)
    expect(canEditProject(SIGNED_OUT, { created_by: null })).toBe(false)
  })
})

describe('profileHref', () => {
  const viewer = (...permissions: string[]) => ({ userId: 'me', permissions })

  it('opens the own sheet', () => {
    expect(profileHref(viewer(), 'me')).toBe('#/cuenta/ficha')
  })

  it('goes to the admin section the viewer can reach', () => {
    expect(profileHref(ADMIN, 'u1')).toBe('#/admin/usuarios/u1')
    expect(profileHref(viewer('profiles.verify'), 'u1')).toBe('#/admin/validaciones/u1')
  })

  it('gives nothing to who may not read it, or has no way there', () => {
    expect(profileHref(viewer('users.manage', 'pins.write'), 'u1')).toBeNull()
    expect(profileHref(viewer('profiles.authorize_pin'), 'u1')).toBeNull()
  })
})


describe('permissions limited to zones', () => {
  const zoned = { ...SUBSCRIBER, zones: { 'pins.write': ['MX'], 'projects.update_any': ['MX'] } }

  it('open the screen, and act only on their countries', () => {
    expect(canAnywhere(zoned, 'pins.write')).toBe(true)
    expect(can(zoned, 'pins.write')).toBe(false)
    expect(canIn(zoned, 'pins.write', 'MX')).toBe(true)
    expect(canIn(zoned, 'pins.write', 'ES')).toBe(false)
    expect(canIn(zoned, 'pins.write', null)).toBe(false)
    expect(canAnywhere(zoned, 'pins.approve')).toBe(false)
  })

  it('let a project of the zone be edited', () => {
    expect(canEditProject(zoned, { created_by: 'other', country_code: 'MX' })).toBe(true)
    expect(canEditProject(zoned, { created_by: 'other', country_code: 'ES' })).toBe(false)
  })

  it('global permissions reach any country, known or not', () => {
    expect(canIn(ADMIN, 'pins.write', null)).toBe(true)
  })
})
