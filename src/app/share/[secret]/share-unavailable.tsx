import { LinkIcon } from 'lucide-react'

/** Shown when a share link is unknown, off, reset, or not meant for this user. It names nothing. */
export function ShareUnavailable() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-sm text-center space-y-3">
        <LinkIcon className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden />
        <h1 className="text-lg font-semibold">This link is not available</h1>
        <p className="text-sm text-muted-foreground">
          The link may have been turned off or replaced, or it was not shared with your account. Ask the
          person who sent it for a new link.
        </p>
      </div>
    </main>
  )
}
