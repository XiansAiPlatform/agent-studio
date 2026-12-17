// Next.js calls register() once when the server starts (dev and standalone build).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { addTimestampsToConsole } = await import('./lib/server/console-timestamps')
    addTimestampsToConsole()
  }
}
