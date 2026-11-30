import { describe, expect, it } from 'vitest'
import {
  applyOnBehalfOfHeader,
  ENFORCE_ON_BEHALF_OF_HEADER,
  ON_BEHALF_OF_HEADER,
  runWithOnBehalfOf,
} from './on-behalf-of'

describe('applyOnBehalfOfHeader', () => {
  it('sends the scoped user and opts in to deny', () => {
    const headers: Record<string, string> = {}
    runWithOnBehalfOf('visitor@example.com', () => applyOnBehalfOfHeader(headers))
    expect(headers[ON_BEHALF_OF_HEADER]).toBe('visitor@example.com')
    expect(headers[ENFORCE_ON_BEHALF_OF_HEADER]).toBe('true')
  })

  it('does not opt in for a fallback identity', () => {
    const headers: Record<string, string> = {}
    applyOnBehalfOfHeader(headers, 'edge@example.com')
    expect(headers[ON_BEHALF_OF_HEADER]).toBe('edge@example.com')
    expect(headers[ENFORCE_ON_BEHALF_OF_HEADER]).toBeUndefined()
  })

  it('discards caller-supplied values in any case', () => {
    const headers: Record<string, string> = {
      'x-on-behalf-of': 'spoof@example.com',
      'X-ENFORCE-ON-BEHALF-OF': 'false',
    }
    runWithOnBehalfOf('real@example.com', () => applyOnBehalfOfHeader(headers))
    expect(headers).toEqual({
      [ON_BEHALF_OF_HEADER]: 'real@example.com',
      [ENFORCE_ON_BEHALF_OF_HEADER]: 'true',
    })
  })

  it('sends neither header without an identity', () => {
    const headers: Record<string, string> = { 'X-Enforce-On-Behalf-Of': 'true' }
    applyOnBehalfOfHeader(headers)
    expect(headers).toEqual({})
  })
})
