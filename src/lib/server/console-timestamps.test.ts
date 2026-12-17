import assert from 'node:assert/strict'
import { format } from 'node:util'
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { addTimestampsToConsole, withTimestamp } from './console-timestamps.ts'

const NOW = new Date('2026-12-16T10:55:33.850Z')
const PATCHED = Symbol.for('agent-studio.consoleTimestamps')

describe('withTimestamp', () => {
  it('joins the ISO UTC time onto a string first argument', () => {
    assert.deepEqual(withTimestamp(['[Auth] ready'], NOW), ['2026-12-16T10:55:33.850Z [Auth] ready'])
  })

  it('keeps printf-style format strings working', () => {
    const args = withTimestamp(['[Xians Tenants] Failed to fetch tenant: %s', 't1'], NOW)
    assert.equal(format(...(args as [string, ...unknown[]])), '2026-12-16T10:55:33.850Z [Xians Tenants] Failed to fetch tenant: t1')
  })

  it('adds the time as its own argument when the first argument is not a string', () => {
    const err = new Error('boom')
    assert.deepEqual(withTimestamp([err], NOW), ['2026-12-16T10:55:33.850Z', err])
  })
})

describe('addTimestampsToConsole', () => {
  const methods = ['log', 'info', 'warn', 'error', 'debug'] as const
  const originals = Object.fromEntries(methods.map((m) => [m, console[m]]))
  let written: unknown[][]

  beforeEach(() => {
    written = []
    console.log = (...args: unknown[]) => { written.push(args) }
    vi.useFakeTimers({ now: NOW })
  })

  afterEach(() => {
    // Restore the real console so no other test prints with timestamps.
    Object.assign(console, originals)
    delete (console as unknown as Record<symbol, unknown>)[PATCHED]
    vi.useRealTimers()
  })

  it('prefixes once, even when installed twice (dev hot-reload)', () => {
    addTimestampsToConsole()
    addTimestampsToConsole()
    console.log('hello')
    assert.deepEqual(written, [['2026-12-16T10:55:33.850Z hello']])
  })
})
