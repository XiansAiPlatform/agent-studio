// Prefixes every server-side console line with an ISO-8601 UTC timestamp, so
// `kubectl logs` shows when each line was written. Installed once at server
// start by src/instrumentation.ts.

const PATCHED = Symbol.for('agent-studio.consoleTimestamps')
const METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const

/**
 * Adds the timestamp to the first argument when it is a string, so
 * printf-style calls such as console.error('Failed: %s', id) keep working.
 */
export function withTimestamp(args: unknown[], now: Date = new Date()): unknown[] {
  const ts = now.toISOString()
  return typeof args[0] === 'string' ? [`${ts} ${args[0]}`, ...args.slice(1)] : [ts, ...args]
}

export function addTimestampsToConsole(): void {
  const c = console as Console & { [PATCHED]?: boolean }
  if (c[PATCHED]) return // dev hot-reload can run register() more than once
  c[PATCHED] = true
  for (const method of METHODS) {
    const original = console[method].bind(console)
    console[method] = (...args: unknown[]) => original(...withTimestamp(args))
  }
}
