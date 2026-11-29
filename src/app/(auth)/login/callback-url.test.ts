import { describe, expect, it } from 'vitest'
import { shareCallbackPath } from './callback-url'

const SECRET = 'AbCdEfGhIjKlMnOp_-12'
const ORIGIN = 'https://studio.example.com'

describe('shareCallbackPath', () => {
  it('accepts a relative share path', () => {
    expect(shareCallbackPath(`/share/${SECRET}`)).toBe(`/share/${SECRET}`)
    expect(shareCallbackPath(`/share/${SECRET}/`)).toBe(`/share/${SECRET}/`)
  })

  it('accepts a same-origin absolute share URL as its path', () => {
    expect(shareCallbackPath(`${ORIGIN}/share/${SECRET}`, ORIGIN)).toBe(`/share/${SECRET}`)
  })

  it.each([
    ['another origin', `https://evil.example.com/share/${SECRET}`],
    ['a protocol-relative URL', `//evil.example.com/share/${SECRET}`],
    ['another path', '/dashboard'],
    ['a nested path', `/share/${SECRET}/../../admin`],
    ['a query string', `/share/${SECRET}?x=1`],
    ['an absolute URL with a query', `${ORIGIN}/share/${SECRET}?x=1`],
    ['a short secret', '/share/short'],
    ['an empty value', ''],
  ])('rejects %s', (_name, value) => {
    expect(shareCallbackPath(value, ORIGIN)).toBeNull()
  })

  it('rejects an absolute URL when no origin is configured', () => {
    expect(shareCallbackPath(`${ORIGIN}/share/${SECRET}`)).toBeNull()
  })

  it('reads the first value of a repeated parameter', () => {
    expect(shareCallbackPath([`/share/${SECRET}`, '/dashboard'])).toBe(`/share/${SECRET}`)
  })
})
