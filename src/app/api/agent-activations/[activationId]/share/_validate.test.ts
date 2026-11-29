import { describe, expect, it } from 'vitest'
import { parseUpdate } from './_validate'

describe('parseUpdate', () => {
  it('accepts a valid update and defaults domains', () => {
    expect(parseUpdate({ audience: 'signed-in', enabled: true })).toEqual({
      audience: 'signed-in',
      domains: [],
      enabled: true,
    })
  })

  it.each([
    ['no body', null],
    ['an unknown audience', { audience: 'everyone', enabled: true }],
    ['a non-boolean enabled', { audience: 'signed-in', enabled: 'yes' }],
    ['non-string domains', { audience: 'email-domain', enabled: true, domains: [1] }],
    ['too many domains', { audience: 'email-domain', enabled: true, domains: Array.from({ length: 21 }, (_, i) => `d${i}.com`) }],
  ])('rejects %s', (_name, body) => {
    expect(typeof parseUpdate(body)).toBe('string')
  })
})
